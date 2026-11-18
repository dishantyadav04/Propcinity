import { z } from 'zod'
import type { AdminLead, LeadActivityType } from '@/types/admin-lead'
import { isClosedStatus } from '@/lib/lead-status'

/** Reasons an admin can record when a consultation is cancelled. */
export const CONSULTATION_CANCEL_REASONS = [
  'buyer_cancelled',
  'no_show',
  'date_conflict',
  'other',
] as const

export type ConsultationCancelReason = (typeof CONSULTATION_CANCEL_REASONS)[number]

export const CONSULTATION_CANCEL_LABELS: Record<ConsultationCancelReason, string> = {
  buyer_cancelled: 'Buyer cancelled',
  no_show: 'No show',
  date_conflict: 'Date conflict',
  other: 'Other',
}

const isoDateTime = z.string().datetime({ offset: true })

export const consultationActionSchema = z
  .discriminatedUnion('action', [
    z.object({
      action: z.literal('reschedule'),
      site_visit_at: isoDateTime,
    }),
    z.object({
      action: z.literal('cancel'),
      cancel_reason: z.enum(CONSULTATION_CANCEL_REASONS),
    }),
  ])
  .refine(
    (data) => data.action !== 'reschedule' || new Date(data.site_visit_at).getTime() > Date.now(),
    { message: 'Choose a future date and time for the consultation', path: ['site_visit_at'] },
  )

export type ConsultationAction = z.infer<typeof consultationActionSchema>

export type ConsultationPlan = {
  update: Record<string, unknown>
  activity: {
    type: LeadActivityType
    body: string
    meta: Record<string, unknown>
  }
}

/**
 * Pure planner for a consultation change. Keeping this separate from Supabase
 * makes the transition rules unit-testable.
 */
export function planConsultationAction({
  lead,
  action,
  now = new Date(),
}: {
  lead: Pick<AdminLead, 'site_visit_at' | 'reschedule_count' | 'cancelled_at' | 'status'>
  action: ConsultationAction
  now?: Date
}): ConsultationPlan {
  if (isClosedStatus(lead.status)) {
    throw new Error('This lead is closed. Reopen it before changing the consultation.')
  }

  if (action.action === 'reschedule') {
    const update: Record<string, unknown> = {
      site_visit_at: action.site_visit_at,
      reschedule_count: (lead.reschedule_count ?? 0) + 1,
      cancelled_at: null,
      cancel_reason: null,
    }
    // A scheduled date means the lead is in "visit scheduled", unless it is already further along.
    if (lead.status === 'new' || lead.status === 'contacted') {
      update.status = 'site_visit_scheduled'
      update.status_changed_at = now.toISOString()
    }
    return {
      update,
      activity: {
        type: 'consultation_rescheduled',
        body: `Rescheduled to ${new Date(action.site_visit_at).toLocaleString('en-IN')}`,
        meta: { from: lead.site_visit_at ?? null, to: action.site_visit_at },
      },
    }
  }

  if (lead.cancelled_at) {
    throw new Error('This consultation is already cancelled.')
  }

  const update: Record<string, unknown> = {
    cancelled_at: now.toISOString(),
    cancel_reason: action.cancel_reason,
    next_follow_up_at: null,
  }
  if (lead.status === 'site_visit_scheduled') {
    update.status = 'contacted'
    update.status_changed_at = now.toISOString()
    update.site_visit_at = null // the original date stays in the activity meta
  }
  return {
    update,
    activity: {
      type: 'consultation_cancelled',
      body: `Consultation cancelled: ${CONSULTATION_CANCEL_LABELS[action.cancel_reason]}`,
      meta: { reason: action.cancel_reason, scheduled_for: lead.site_visit_at ?? null },
    },
  }
}

/** A consultation is active until it is cancelled or the lead is closed. */
export function isActiveConsultation(
  lead: Pick<AdminLead, 'journey_stage' | 'cancelled_at' | 'status'>,
): boolean {
  return (
    lead.journey_stage === 'consultation_requested' &&
    !lead.cancelled_at &&
    !isClosedStatus(lead.status)
  )
}
