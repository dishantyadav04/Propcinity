import { z } from 'zod'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { LeadActivityOutcome, LeadActivityType, LeadStatus } from '@/types/admin-lead'
import { planConsultationAction, type ConsultationAction } from '@/lib/lead-consultation'
import { toIndianMobile } from '@/lib/phone'
import { ACTIVE_STATUSES, CLOSED_STATUSES, isClosedStatus } from '@/lib/lead-status'
import { logger } from '@/lib/logger'

export { ACTIVE_STATUSES, CLOSED_STATUSES, isClosedStatus }

export const LOST_REASONS = [
  'budget_mismatch',
  'chose_competitor',
  'not_interested',
  'unreachable',
  'location_mismatch',
  'postponed',
  'duplicate',
  'other',
] as const

export const LOST_REASON_LABELS: Record<(typeof LOST_REASONS)[number], string> = {
  budget_mismatch: 'Budget mismatch',
  chose_competitor: 'Chose a competitor',
  not_interested: 'Not interested',
  unreachable: 'Unreachable',
  location_mismatch: 'Location mismatch',
  postponed: 'Postponed',
  duplicate: 'Duplicate lead',
  other: 'Other',
}

export const MAX_BULK_LEADS = 100

export const CLIENT_ACTIVITY_TYPES = [
  'note',
  'call',
  'whatsapp',
  'email',
  'follow_up',
  'site_visit',
] as const

export const ACTIVITY_OUTCOMES = [
  'connected',
  'no_answer',
  'busy',
  'wrong_number',
  'callback_requested',
  'not_interested',
] as const

export const CONTACT_ACTIVITY_TYPES: ReadonlySet<LeadActivityType> = new Set(['call', 'whatsapp', 'email'])

const isoDateTime = z.string().datetime({ offset: true })
const statusEnum = z.enum([
  'new',
  'contacted',
  'site_visit_scheduled',
  'site_visit_done',
  'qualified',
  'negotiating',
  'closed_won',
  'closed_lost',
  'rejected',
])

export const leadPatchSchema = z
  .object({
    status: statusEnum.optional(),
    lost_reason: z.enum(LOST_REASONS).nullable().optional(),
    site_visit_at: isoDateTime.nullable().optional(),
    assigned_to: z.string().uuid().nullable().optional(),
    next_follow_up_at: isoDateTime.nullable().optional(),
    closed_value: z.number().nonnegative().max(1_000_000_000_000).nullable().optional(),
  })
  .refine((data) => {
    if (data.status === 'closed_lost' || data.status === 'rejected') {
      return Boolean(data.lost_reason)
    }
    return true
  }, { message: 'A lost reason is required when closing a lead', path: ['lost_reason'] })
  .refine((data) => {
    if (data.status === 'closed_won') {
      return typeof data.closed_value === 'number' && data.closed_value > 0
    }
    return true
  }, { message: 'The final deal value is required when marking a lead won', path: ['closed_value'] })
  .refine((data) => {
    if (data.status === 'site_visit_scheduled') {
      if (!data.site_visit_at) return false
      return new Date(data.site_visit_at).getTime() > Date.now()
    }
    return true
  }, { message: 'A future site visit date is required', path: ['site_visit_at'] })

export const leadActivitySchema = z.object({
  type: z.enum(CLIENT_ACTIVITY_TYPES),
  outcome: z.enum(ACTIVITY_OUTCOMES).optional(),
  body: z.string().trim().max(5000).optional(),
  nextFollowUpAt: isoDateTime.optional(),
  siteVisitAt: isoDateTime.optional(),
})

export const leadBulkSchema = z
  .object({
    ids: z.array(z.string().uuid()).min(1).max(MAX_BULK_LEADS),
    action: z.enum(['assign', 'status', 'follow_up']),
    value: z.string().trim().min(1),
    lost_reason: z.enum(LOST_REASONS).optional(),
    site_visit_at: isoDateTime.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.action === 'assign' && data.value !== 'unassigned' && !z.string().uuid().safeParse(data.value).success) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid advisor id', path: ['value'] })
    }
    if (data.action === 'status') {
      const parsed = statusEnum.safeParse(data.value)
      if (!parsed.success) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid status', path: ['value'] })
      }
      if (data.value === 'closed_won') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Close won leads individually so the deal value can be recorded',
          path: ['value'],
        })
      }
      if ((data.value === 'closed_lost' || data.value === 'rejected') && !data.lost_reason) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'A lost reason is required', path: ['lost_reason'] })
      }
      if (data.value === 'site_visit_scheduled') {
        if (!data.site_visit_at || new Date(data.site_visit_at).getTime() <= Date.now()) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'A future site visit date is required', path: ['site_visit_at'] })
        }
      }
    }
    if (data.action === 'follow_up' && !isoDateTime.safeParse(data.value).success) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid follow-up date', path: ['value'] })
    }
  })

export type LeadPatchInput = z.infer<typeof leadPatchSchema>
export type LeadActivityInput = z.infer<typeof leadActivitySchema>
export type LeadBulkInput = z.infer<typeof leadBulkSchema>

export type Actor = { id: string | null; name: string }

export function normalizePhone(value: string | null | undefined): string {
  return toIndianMobile(value)
}

export function statusLabel(status: string): string {
  return status.replace(/_/g, ' ')
}

export class LeadConflictError extends Error {
  constructor() {
    super('Lead was changed by someone else. Refresh and try again.')
    this.name = 'LeadConflictError'
  }
}

export class LeadTransitionError extends Error {
  constructor(from: string, to: string) {
    super(`Cannot move a lead from ${from} to ${to}`)
    this.name = 'LeadTransitionError'
  }
}

/** Statuses that imply a human actually reached the buyer. */
const CONTACT_IMPLIED_STATUSES: ReadonlySet<LeadStatus> = new Set([
  'contacted', 'site_visit_scheduled', 'site_visit_done', 'qualified', 'negotiating', 'closed_won',
])

export function impliesContact(status: LeadStatus): boolean {
  return CONTACT_IMPLIED_STATUSES.has(status)
}

/**
 * Active <-> active and active -> closed are free (the board is a kanban).
 * A closed lead can only be reopened to "contacted" (or switched between closed states).
 */
export function assertTransition(from: LeadStatus, to: LeadStatus): void {
  if (from === to) return
  if (isClosedStatus(from) && !isClosedStatus(to) && to !== 'contacted') {
    throw new LeadTransitionError(from, to)
  }
}

/** Derived columns that must follow a status change. */
export function derivedFieldsForStatus(to: LeadStatus, patchLostReason?: string | null): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (to !== 'closed_won') out.closed_value = null
  if (to === 'closed_lost' || to === 'rejected') out.lost_reason = patchLostReason ?? null
  else out.lost_reason = null
  if (isClosedStatus(to)) out.next_follow_up_at = null
  return out
}

/** Resolve the optional "acting as" advisor from the request header. */
export async function getActor(req: Request, supabase: SupabaseClient): Promise<Actor> {
  const actorId = req.headers.get('x-admin-actor')
  if (!actorId || !z.string().uuid().safeParse(actorId).success) {
    return { id: null, name: 'Admin' }
  }

  const { data, error } = await supabase
    .from('advisors')
    .select('id, name, is_active')
    .eq('id', actorId)
    .maybeSingle()

  if (error || !data || data.is_active === false) {
    return { id: null, name: 'Admin' }
  }
  return { id: data.id as string, name: data.name as string }
}

type ActivityInsert = {
  lead_id: string
  type: LeadActivityType
  outcome: LeadActivityOutcome | null
  body: string | null
  meta: Record<string, unknown>
  actor_id: string | null
  actor_name: string
}

function activityRow(
  leadId: string,
  type: LeadActivityType,
  actor: Actor,
  options: {
    outcome?: LeadActivityOutcome | null
    body?: string | null
    meta?: Record<string, unknown>
  } = {},
): ActivityInsert {
  return {
    lead_id: leadId,
    type,
    outcome: options.outcome ?? null,
    body: options.body ?? null,
    meta: options.meta ?? {},
    actor_id: actor.id,
    actor_name: actor.name,
  }
}

export async function mutateLead({
  supabase,
  leadId,
  patch = {},
  activity,
  actor,
}: {
  supabase: SupabaseClient
  leadId: string
  patch?: LeadPatchInput
  activity?: LeadActivityInput
  actor: Actor
}): Promise<{ lead: Record<string, unknown>; autoAdvanced: boolean; activities: Record<string, unknown>[] }> {
  const { data: current, error } = await supabase.from('leads').select('*').eq('id', leadId).single()
  if (error || !current) throw new Error('Lead not found')

  const now = new Date().toISOString()
  const currentStatus = current.status as LeadStatus
  const update: Record<string, unknown> = { ...patch }
  const activityRows: ActivityInsert[] = []
  let autoAdvanced = false

  if (patch.status && patch.status !== currentStatus) {
    assertTransition(currentStatus, patch.status)
    update.status_changed_at = now
    Object.assign(update, derivedFieldsForStatus(patch.status, patch.lost_reason))
    if (patch.status === 'closed_won') update.closed_value = patch.closed_value
    activityRows.push(activityRow(leadId, 'status_change', actor, {
      meta: { from: currentStatus, to: patch.status },
    }))
  }

  if (patch.assigned_to !== undefined && patch.assigned_to !== current.assigned_to) {
    update.assigned_at = now
    activityRows.push(activityRow(leadId, 'assignment', actor, {
      meta: { from: current.assigned_to ?? null, to: patch.assigned_to },
    }))
  }

  if (activity) {
    activityRows.push(activityRow(leadId, activity.type, actor, {
      outcome: activity.outcome,
      body: activity.body,
    }))

    if (CONTACT_ACTIVITY_TYPES.has(activity.type)) {
      update.last_contacted_at = now
      if (!current.first_contacted_at) update.first_contacted_at = now
      update.next_follow_up_at = activity.nextFollowUpAt ?? current.next_follow_up_at ?? null

      if (currentStatus === 'new' && !patch.status) {
        update.status = 'contacted'
        update.status_changed_at = now
        autoAdvanced = true
        activityRows.push(activityRow(leadId, 'status_change', actor, {
          meta: { from: 'new', to: 'contacted', auto: true },
        }))
      }
    } else if (activity.type === 'follow_up') {
      update.next_follow_up_at = activity.nextFollowUpAt ?? current.next_follow_up_at ?? null
    } else if (activity.type === 'site_visit') {
      if (activity.siteVisitAt) update.site_visit_at = activity.siteVisitAt
    }
  }

  if (patch.status && impliesContact(patch.status) && !current.first_contacted_at) {
    update.first_contacted_at = now
  }

  const { data: updatedRows, error: updateError } = await supabase
    .from('leads')
    .update(update)
    .eq('id', leadId)
    .eq('status', currentStatus) // optimistic concurrency: nobody changed the status since we read it
    .select('*, projects(name, location, city), advisors(id, name)')

  if (updateError) throw new Error('Failed to update lead')
  const updated = updatedRows?.[0]
  if (!updated) throw new LeadConflictError()

  let inserted: Record<string, unknown>[] = []
  if (activityRows.length > 0) {
    const { data: rows, error: activityError } = await supabase
      .from('lead_activities')
      .insert(activityRows)
      .select()
    if (activityError) {
      logger.error('[lead-crm] activity insert failed:', { detail: activityError })
    } else {
      inserted = (rows ?? []) as Record<string, unknown>[]
    }
  }

  return { lead: updated as Record<string, unknown>, autoAdvanced, activities: inserted }
}

/**
 * Cancel or reschedule a consultation. The caller has already validated the
 * action with consultationActionSchema.
 */
export async function mutateConsultation({
  supabase,
  leadId,
  action,
  actor,
}: {
  supabase: SupabaseClient
  leadId: string
  action: ConsultationAction
  actor: Actor
}): Promise<{ lead: Record<string, unknown>; activity: Record<string, unknown> | null }> {
  const { data: current, error } = await supabase.from('leads').select('*').eq('id', leadId).single()
  if (error || !current) throw new Error('Lead not found')

  const plan = planConsultationAction({
    lead: {
      site_visit_at: (current.site_visit_at as string | null) ?? null,
      reschedule_count: Number(current.reschedule_count) || 0,
      cancelled_at: (current.cancelled_at as string | null) ?? null,
      status: current.status as LeadStatus,
    },
    action,
  })

  const { data: updatedRows, error: updateError } = await supabase
    .from('leads')
    .update(plan.update)
    .eq('id', leadId)
    .eq('status', current.status as string)
    .select('*, projects(name, location, city), advisors(id, name)')

  if (updateError) throw new Error('Failed to update consultation')
  const updated = updatedRows?.[0]
  if (!updated) throw new LeadConflictError()

  const { data: rows, error: activityError } = await supabase
    .from('lead_activities')
    .insert(activityRow(leadId, plan.activity.type, actor, {
      body: plan.activity.body,
      meta: plan.activity.meta,
    }))
    .select()

  if (activityError) {
    logger.error('[lead-crm] consultation activity insert failed:', { detail: activityError })
  }

  return {
    lead: updated as Record<string, unknown>,
    activity: ((rows ?? [])[0] as Record<string, unknown> | undefined) ?? null,
  }
}
