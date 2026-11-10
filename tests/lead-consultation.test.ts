import { describe, expect, it } from 'vitest'
import {
  CONSULTATION_CANCEL_REASONS,
  consultationActionSchema,
  isActiveConsultation,
  planConsultationAction,
} from '@/lib/lead-consultation'

const future = new Date(Date.now() + 86_400_000).toISOString()
const past = new Date(Date.now() - 86_400_000).toISOString()

describe('consultationActionSchema', () => {
  it('requires a future date when rescheduling', () => {
    expect(consultationActionSchema.safeParse({ action: 'reschedule', site_visit_at: past }).success).toBe(false)
    expect(consultationActionSchema.safeParse({ action: 'reschedule', site_visit_at: future }).success).toBe(true)
  })

  it('requires a known cancellation reason', () => {
    expect(consultationActionSchema.safeParse({ action: 'cancel', cancel_reason: 'whatever' }).success).toBe(false)
    for (const reason of CONSULTATION_CANCEL_REASONS) {
      expect(consultationActionSchema.safeParse({ action: 'cancel', cancel_reason: reason }).success).toBe(true)
    }
  })
})

describe('planConsultationAction', () => {
  it('increments the reschedule count and clears a previous cancellation', () => {
    const plan = planConsultationAction({
      lead: { site_visit_at: past, reschedule_count: 2, cancelled_at: past },
      action: { action: 'reschedule', site_visit_at: future },
    })

    expect(plan.update).toMatchObject({
      site_visit_at: future,
      reschedule_count: 3,
      cancelled_at: null,
      cancel_reason: null,
    })
    expect(plan.activity).toMatchObject({
      type: 'consultation_rescheduled',
      meta: { from: past, to: future },
    })
  })

  it('records the cancellation time, reason and clears the follow-up', () => {
    const now = new Date('2026-11-10T09:00:00.000Z')
    const plan = planConsultationAction({
      lead: { site_visit_at: future, reschedule_count: 0, cancelled_at: null },
      action: { action: 'cancel', cancel_reason: 'no_show' },
      now,
    })

    expect(plan.update).toEqual({
      cancelled_at: now.toISOString(),
      cancel_reason: 'no_show',
      next_follow_up_at: null,
    })
    expect(plan.activity).toMatchObject({
      type: 'consultation_cancelled',
      meta: { reason: 'no_show', scheduled_for: future },
    })
  })
})

describe('isActiveConsultation', () => {
  it('is true only for a requested consultation that is not cancelled', () => {
    expect(isActiveConsultation({ journey_stage: 'consultation_requested', cancelled_at: null })).toBe(true)
    expect(isActiveConsultation({ journey_stage: 'consultation_requested', cancelled_at: past })).toBe(false)
    expect(isActiveConsultation({ journey_stage: 'onboarding', cancelled_at: null })).toBe(false)
  })
})
