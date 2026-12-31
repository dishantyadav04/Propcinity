import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { ACTIVE_STATUSES } from '@/lib/lead-crm'
import type { LeadAggregates } from '@/types/dashboard'
import { logger } from '@/lib/logger'

type Supabase = NonNullable<ReturnType<typeof createAdminSupabaseClient>>

function dayBounds(now = new Date()) {
  const start = new Date(now)
  start.setUTCHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + 1)
  return { start: start.toISOString(), end: end.toISOString() }
}

async function countQueries(supabase: Supabase, now = new Date()): Promise<LeadAggregates> {
  const base = () => supabase.from('leads').select('*', { count: 'exact', head: true })
  const active = () => base().in('status', [...ACTIVE_STATUSES])
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString()
  const weekAhead = new Date(now.getTime() + 7 * 86_400_000).toISOString()
  const { end } = dayBounds(now)

  const [
    total,
    hot,
    warm,
    cold,
    new7d,
    uncontacted,
    hotUncontacted,
    overdue,
    dueToday,
    unassigned,
    siteVisits,
    won,
    lost,
    ...pipelineRows
  ] = await Promise.all([
    base(),
    base().eq('intent_label', 'hot'),
    base().eq('intent_label', 'warm'),
    base().eq('intent_label', 'cold'),
    base().gte('created_at', weekAgo),
    active().is('first_contacted_at', null),
    active().eq('intent_label', 'hot').is('first_contacted_at', null),
    active().not('next_follow_up_at', 'is', null).lt('next_follow_up_at', now.toISOString()),
    active().gte('next_follow_up_at', now.toISOString()).lt('next_follow_up_at', end),
    active().is('assigned_to', null),
    active()
      .eq('status', 'site_visit_scheduled')
      .gte('site_visit_at', now.toISOString())
      .lte('site_visit_at', weekAhead),
    base().eq('status', 'closed_won'),
    base().in('status', ['closed_lost', 'rejected']),
    ...ACTIVE_STATUSES.map((status) => active().eq('status', status)),
  ])

  const pipeline: Record<string, number> = {}
  ACTIVE_STATUSES.forEach((status, index) => {
    pipeline[status] = pipelineRows[index]?.count ?? 0
  })

  return {
    total: total.count ?? 0,
    hot: hot.count ?? 0,
    warm: warm.count ?? 0,
    cold: cold.count ?? 0,
    new7d: new7d.count ?? 0,
    uncontacted: uncontacted.count ?? 0,
    hotUncontacted: hotUncontacted.count ?? 0,
    overdue: overdue.count ?? 0,
    dueToday: dueToday.count ?? 0,
    unassigned: unassigned.count ?? 0,
    siteVisitsThisWeek: siteVisits.count ?? 0,
    won: won.count ?? 0,
    lost: lost.count ?? 0,
    pipeline,
  }
}

export async function GET(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const [rpcResult, projectCount, builderCount, userCount, recentResult, unreadResult] = await Promise.all([
    supabase.rpc('admin_dashboard_stats'),
    supabase.from('projects').select('*', { count: 'exact', head: true }),
    supabase.from('builders').select('*', { count: 'exact', head: true }),
    supabase.from('user_profiles').select('*', { count: 'exact', head: true }),
    supabase
      .from('leads')
      .select('id, name, phone, status, intent_label, created_at, projects(name)')
      .order('created_at', { ascending: false })
      .limit(6),
    supabase.from('contact_messages').select('*', { count: 'exact', head: true }).eq('status', 'new'),
  ])

  let leads: LeadAggregates
  const rpc = rpcResult.data as LeadAggregates | null
  if (!rpcResult.error && rpc && typeof rpc.total === 'number') {
    leads = {
      ...rpc,
      pipeline: rpc.pipeline ?? {},
    }
  } else {
    if (rpcResult.error) {
      logger.warn('[dashboard-stats] RPC unavailable, using count queries:', { detail: rpcResult.error.message })
    }
    leads = await countQueries(supabase)
  }

  if (recentResult.error) {
    logger.error('[dashboard-stats] recent leads error:', { detail: recentResult.error })
  }

  return NextResponse.json({
    projects: projectCount.count ?? 0,
    builders: builderCount.count ?? 0,
    users: userCount.count ?? 0,
    unreadContact: unreadResult.count ?? 0,
    leads,
    recentLeads: recentResult.data ?? [],
  }, { headers: noStore() })
}
