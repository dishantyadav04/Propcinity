import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { getActor, assertTransition, derivedFieldsForStatus, impliesContact, leadBulkSchema, type Actor } from '@/lib/lead-crm'
import type { LeadStatus } from '@/types/admin-lead'
import { logAdminAction } from '@/lib/admin-audit-server'
import { logger } from '@/lib/logger'

type BulkLead = {
  id: string
  status: string
  assigned_to: string | null
  first_contacted_at: string | null
}

function activity(
  leadId: string,
  type: 'assignment' | 'status_change' | 'follow_up',
  actor: Actor,
  meta: Record<string, unknown>,
) {
  return { lead_id: leadId, type, meta, actor_id: actor.id, actor_name: actor.name }
}

export async function POST(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => null)
  const parsed = leadBulkSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid bulk action' }, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { ids, action, value, lost_reason: lostReason, site_visit_at: siteVisitAt } = parsed.data

  const { data, error } = await supabase
    .from('leads')
    .select('id, status, assigned_to, first_contacted_at')
    .in('id', ids)

  if (error) {
    logger.error('[admin/leads/bulk] load error:', { detail: error })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  const current = (data ?? []) as BulkLead[]
  if (current.length === 0) {
    return NextResponse.json({ updated: 0 }, { headers: noStore() })
  }

  const actor = await getActor(req, supabase)
  const now = new Date().toISOString()
  const update: Record<string, unknown> = {}
  const activityRows: Record<string, unknown>[] = []

  if (action === 'assign') {
    const nextAssignee = value === 'unassigned' ? null : value
    update.assigned_to = nextAssignee
    update.assigned_at = now
    for (const lead of current) {
      if (lead.assigned_to !== nextAssignee) {
        activityRows.push(activity(lead.id, 'assignment', actor, {
          from: lead.assigned_to,
          to: nextAssignee,
        }))
      }
    }
  }

  let targetIds = current.map((lead) => lead.id)

  if (action === 'status') {
    const changing = current.filter((lead) => lead.status !== value)
    // Skip leads whose transition is illegal instead of failing the whole batch.
    const allowed = changing.filter((lead) => {
      try { assertTransition(lead.status as LeadStatus, value as LeadStatus); return true } catch { return false }
    })
    targetIds = allowed.map((lead) => lead.id) // only touch leads that actually change

    update.status = value
    update.status_changed_at = now
    Object.assign(update, derivedFieldsForStatus(value as LeadStatus, lostReason))
    if (value === 'site_visit_scheduled' && siteVisitAt) update.site_visit_at = siteVisitAt

    for (const lead of allowed) {
      activityRows.push(activity(lead.id, 'status_change', actor, { from: lead.status, to: value }))
    }

    if (impliesContact(value as LeadStatus)) {
      const touched = allowed.filter((lead) => !lead.first_contacted_at).map((lead) => lead.id)
      if (touched.length > 0) {
        const { error: contactError } = await supabase
          .from('leads')
          .update({ first_contacted_at: now })
          .in('id', touched)
          .is('first_contacted_at', null)
        if (contactError) logger.error('[admin/leads/bulk] first contact update error:', { detail: contactError })
      }
    }
  }

  if (action === 'follow_up') {
    update.next_follow_up_at = value
    for (const lead of current) {
      activityRows.push(activity(lead.id, 'follow_up', actor, { next: value }))
    }
  }

  if (targetIds.length === 0) {
    return NextResponse.json({ updated: 0 }, { headers: noStore() })
  }

  const { error: updateError } = await supabase
    .from('leads')
    .update(update)
    .in('id', targetIds)

  if (updateError) {
    logger.error('[admin/leads/bulk] update error:', { detail: updateError })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  if (activityRows.length > 0) {
    const { error: activityError } = await supabase.from('lead_activities').insert(activityRows)
    if (activityError) {
      logger.error('[admin/leads/bulk] activity insert error:', { detail: activityError })
    }
  }

  await logAdminAction(req, {
    action: 'lead.bulk_updated',
    entityType: 'lead',
    entityId: null,
    summary: `Bulk ${action.replace(/_/g, ' ')} on ${current.length} lead${current.length === 1 ? '' : 's'}`,
    meta: { action, value, leadIds: current.map((lead) => lead.id) },
  }, actor)

  return NextResponse.json({ updated: targetIds.length }, { headers: noStore() })
}
