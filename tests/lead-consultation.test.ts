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
      lead: { site_visit_at: past, reschedule_count: 2, cancelled_at: past, status: 'contacted' },
      action: { action: 'reschedule', site_visit_at: future },
    })

    expect(plan.update).toMatchObject({
      site_visit_at: future,
      reschedule_count: 3,
      cancelled_at: null,
      cancel_reason: null,
      status: 'site_visit_scheduled',
    })
    expect(plan.activity).toMatchObject({
      type: 'consultation_rescheduled',
      meta: { from: past, to: future },
    })
  })

  it('records the cancellation time, reason and clears the follow-up', () => {
    const now = new Date('2026-11-10T09:00:00.000Z')
    const plan = planConsultationAction({
      lead: { site_visit_at: future, reschedule_count: 0, cancelled_at: null, status: 'qualified' },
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

  it('moves a scheduled visit back to contacted and drops the date on cancel', () => {
    const plan = planConsultationAction({
      lead: { site_visit_at: future, reschedule_count: 0, cancelled_at: null, status: 'site_visit_scheduled' },
      action: { action: 'cancel', cancel_reason: 'buyer_cancelled' },
    })

    expect(plan.update).toMatchObject({
      status: 'contacted',
      site_visit_at: null,
    })
  })

  it('refuses to cancel twice', () => {
    expect(() =>
      planConsultationAction({
        lead: { site_visit_at: future, reschedule_count: 1, cancelled_at: past, status: 'contacted' },
        action: { action: 'cancel', cancel_reason: 'no_show' },
      }),
    ).toThrow()
  })

  it('refuses to reschedule a closed lead', () => {
    expect(() =>
      planConsultationAction({
        lead: { site_visit_at: null, reschedule_count: 0, cancelled_at: null, status: 'closed_won' },
        action: { action: 'reschedule', site_visit_at: future },
      }),
    ).toThrow()
  })

  it('schedules a visit when rescheduling a brand-new lead', () => {
    const plan = planConsultationAction({
      lead: { site_visit_at: null, reschedule_count: 0, cancelled_at: null, status: 'new' },
      action: { action: 'reschedule', site_visit_at: future },
    })

    expect(plan.update).toMatchObject({ status: 'site_visit_scheduled' })
  })
})

describe('isActiveConsultation', () => {
  it('is true only for a requested consultation that is not cancelled or closed', () => {
    expect(isActiveConsultation({ journey_stage: 'consultation_requested', cancelled_at: null, status: 'contacted' })).toBe(true)
    expect(isActiveConsultation({ journey_stage: 'consultation_requested', cancelled_at: past, status: 'contacted' })).toBe(false)
    expect(isActiveConsultation({ journey_stage: 'consultation_requested', cancelled_at: null, status: 'closed_won' })).toBe(false)
    expect(isActiveConsultation({ journey_stage: 'onboarding', cancelled_at: null, status: 'new' })).toBe(false)
  })
})
