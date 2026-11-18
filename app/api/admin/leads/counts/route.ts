import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { ACTIVE_STATUSES } from '@/lib/lead-crm'
import { staleCutoffIso } from '@/lib/lead-filters'

export async function GET(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const now = new Date()
  const week = new Date(now)
  week.setUTCDate(week.getUTCDate() + 7)
  const start = new Date(now)
  start.setUTCHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + 1)
  const base = () => supabase.from('leads').select('*', { count: 'exact', head: true })
  const active = () => base().in('status', [...ACTIVE_STATUSES])

  const staleCutoff = staleCutoffIso(now)

  const [
    all,
    coldPool,
    activeConsultations,
    uncontacted,
    hotUncontacted,
    overdue,
    stale,
    dueToday,
    unassigned,
    siteVisits,
  ] = await Promise.all([
    base(),
    base().eq('journey_stage', 'onboarding'),
    active().eq('journey_stage', 'consultation_requested').is('cancelled_at', null),
    active().is('first_contacted_at', null),
    active().eq('intent_label', 'hot').is('first_contacted_at', null),
    active().not('next_follow_up_at', 'is', null).lt('next_follow_up_at', now.toISOString()),
    active()
      .lt('created_at', staleCutoff)
      .is('next_follow_up_at', null)
      .or(`last_contacted_at.is.null,last_contacted_at.lt.${staleCutoff}`),
    active().gte('next_follow_up_at', now.toISOString()).lt('next_follow_up_at', end.toISOString()),
    active().is('assigned_to', null),
    active()
      .eq('status', 'site_visit_scheduled')
      .is('cancelled_at', null)
      .gte('site_visit_at', now.toISOString())
      .lte('site_visit_at', week.toISOString()),
  ])

  return NextResponse.json({
    all: all.count ?? 0,
    coldPool: coldPool.count ?? 0,
    activeConsultations: activeConsultations.count ?? 0,
    uncontacted: uncontacted.count ?? 0,
    hotUncontacted: hotUncontacted.count ?? 0,
    overdue: overdue.count ?? 0,
    stale: stale.count ?? 0,
    dueToday: dueToday.count ?? 0,
    unassigned: unassigned.count ?? 0,
    siteVisitsThisWeek: siteVisits.count ?? 0,
  }, { headers: noStore() })
}
