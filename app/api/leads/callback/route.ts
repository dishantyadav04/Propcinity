import { NextRequest, NextResponse, after } from 'next/server'
import { z } from 'zod'
import { generateBookingRef } from '@/lib/booking-ref'
import { createAdminSupabaseClient, createServerSupabaseClient } from '@/lib/supabase-server'
import { sendBuyerConfirmation, sendOpsAlert } from '@/lib/resend'
import { enqueueJob, processPendingJobs } from '@/lib/job-queue'
import { ensureJobHandlersRegistered, JOB_TYPES, type LeadNotificationJobPayload } from '@/lib/jobs/handlers'
import { calculateIntentScore } from '@/services/leads'
import { leadsLimiter, getClientIp, checkRateLimit } from '@/lib/rate-limit'
import { financeSnapshotSchema } from '@/lib/finance-snapshot-schema'
import { logger } from '@/lib/logger'

const schema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Invalid Indian mobile number'),
  email: z.string().email().optional(),
  preferredTime: z.string().optional(),
  timeline: z.enum(['within_3_months', '3_6_months', '6_12_months', 'exploring']).optional().default('exploring'),
  budgetReady: z.enum(['yes_full', 'yes_partial', 'no_still_planning', 'loan_approved']).optional().default('no_still_planning'),
  financeType: z.enum(['self_funded', 'loan_approved', 'loan_not_applied', 'unsure']).optional().default('unsure'),
  purpose: z.enum(['self_use', 'investment', 'both']).optional().default('self_use'),
  triggerSource: z.string().trim().max(100).optional(),
  requestedLoanAmount: z.number().int().positive().max(200_000_000).optional(),
  bankProductId: z.string().uuid().optional(),
  chosenBank: z.string().trim().min(1).max(120).optional(),
  financeConsent: z.literal(true).optional(),
  financeSnapshot: financeSnapshotSchema.optional(),
}).refine((d) => !d.financeSnapshot || d.financeConsent === true, {
  message: 'Consent required',
  path: ['financeConsent'],
})

export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const leadsResult = await checkRateLimit(leadsLimiter, ip)
  if (leadsResult.limited) {
    return NextResponse.json({ error: 'Too many requests.' }, { status: 429 })
  }

  const body = await request.json().catch(() => null)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    logger.warn('[leads/callback] Validation failed:', { detail: JSON.stringify(parsed.error.flatten()) })
    return NextResponse.json({ error: 'Invalid form data' }, { status: 400 })
  }

  const leadData = parsed.data
  const financeFields =
    leadData.financeConsent === true && leadData.financeSnapshot
      ? {
          finance_snapshot: leadData.financeSnapshot,
          finance_consent_at: new Date().toISOString(),
        }
      : {}
  const leadWithScore = calculateIntentScore({
    ...leadData,
    projectId: '00000000-0000-0000-0000-000000000000',
    decisionMaker: 'myself',
    timeline: leadData.timeline,
    budgetReady: leadData.budgetReady,
    financeType: leadData.financeType,
    purpose: leadData.purpose,
  })

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Database connection failed' }, { status: 500 })
  }

  const serverClient = await createServerSupabaseClient()
  let userId: string | null = null
  if (serverClient) {
    const { data: { user } } = await serverClient.auth.getUser()
    userId = user?.id ?? null
  }

  const bookingRef = generateBookingRef()
  const effectiveSource = leadData.triggerSource || 'ai_chat_callback'
  const isLoansAdvisorSource = effectiveSource.startsWith('loans_advisor')
  const dedupeSince = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

  // Check if user already has a recent callback lead (including loans_advisor* sources)
  if (userId) {
    const baseQuery = supabase
      .from('leads')
      .select('id')
      .eq('user_id', userId)
      .is('project_id', null)

    const { data: existingLead } = await (isLoansAdvisorSource
      ? baseQuery.like('trigger_source', 'loans_advisor%')
      : baseQuery.eq('trigger_source', effectiveSource)
    )
      .gte('created_at', dedupeSince)
      .maybeSingle()

    if (existingLead) {
      return NextResponse.json(
        { error: "You've already requested a callback. Our team will contact you soon." },
        { status: 409 }
      )
    }
  } else {
    // Guests have no user_id — dedupe by phone for the last 24h
    const baseQuery = supabase
      .from('leads')
      .select('id')
      .eq('phone', leadData.phone)
      .is('project_id', null)

    const { data: existingGuestLead } = await (isLoansAdvisorSource
      ? baseQuery.like('trigger_source', 'loans_advisor%')
      : baseQuery.eq('trigger_source', effectiveSource)
    )
      .gte('created_at', dedupeSince)
      .maybeSingle()

    if (existingGuestLead) {
      return NextResponse.json(
        { error: "You've already requested a callback. Our team will contact you soon." },
        { status: 409 }
      )
    }
  }

  const isLoanVertical =
    isLoansAdvisorSource ||
    leadData.requestedLoanAmount != null ||
    Boolean(leadData.bankProductId) ||
    Boolean(leadData.chosenBank)

  const loanLeadFields = {
    lead_vertical: isLoanVertical ? 'loan' : 'property',
    ...(leadData.requestedLoanAmount != null
      ? { requested_loan_amount: leadData.requestedLoanAmount }
      : {}),
    ...(leadData.bankProductId ? { bank_product_id: leadData.bankProductId } : {}),
    ...(leadData.chosenBank ? { chosen_bank: leadData.chosenBank } : {}),
  }

  const { data: newLead, error: insertError } = await supabase
    .from('leads')
    .insert({
      project_id: null,
      user_id: userId,
      name: leadData.name,
      phone: leadData.phone,
      email: leadData.email,
      timeline: leadData.timeline,
      budget_ready: leadData.budgetReady,
      finance_type: leadData.financeType,
      decision_maker: 'myself',
      purpose: leadData.purpose,
      preferred_time: leadData.preferredTime,
      intent_score: leadWithScore.intentScore,
      intent_label: leadWithScore.intentLabel,
      trigger_source: effectiveSource,
      journey_stage: 'consultation_requested',
      status: 'new',
      next_follow_up_at: new Date().toISOString(),
      booking_ref: bookingRef,
      ...loanLeadFields,
      ...financeFields,
    })
    .select('id')
    .single()

  if (insertError || !newLead) {
    logger.error('[leads/callback] Insert error:', { detail: insertError })
    return NextResponse.json({ error: 'Failed to save callback request' }, { status: 500 })
  }

  const notificationPayload: LeadNotificationJobPayload = {
    buyer: {
      name: leadData.name,
      email: leadData.email,
      phone: leadData.phone,
      projectName: 'General Property Consultation',
      preferredDate: 'To be confirmed',
      preferredTime: leadData.preferredTime || 'To be confirmed',
      bookingRef,
    },
    ops: {
      name: leadData.name,
      phone: leadData.phone,
      projectName: 'General Property Consultation',
      intentLabel: leadWithScore.intentLabel,
      intentScore: leadWithScore.intentScore,
      timeline: leadData.timeline,
      budgetReady: leadData.budgetReady,
      financeType: leadData.financeType,
      decisionMaker: 'myself',
      preferredTime: leadData.preferredTime,
      bookingRef,
    },
  }

  const enqueued = await enqueueJob({
    jobType: JOB_TYPES.LEAD_NOTIFY_CALLBACK,
    payload: notificationPayload as unknown as Record<string, unknown>,
    dedupeKey: `lead-callback:${bookingRef}`,
  })

  after(async () => {
    try {
      if (enqueued.queued) {
        ensureJobHandlersRegistered()
        await processPendingJobs({ limit: 5, jobTypes: [JOB_TYPES.LEAD_NOTIFY_CALLBACK] })
      } else {
        await Promise.all([
          sendBuyerConfirmation(notificationPayload.buyer),
          sendOpsAlert(notificationPayload.ops),
        ])
      }
    } catch (error) {
      logger.error('Lead notification dispatch error', { detail: error })
    }
  })

  return NextResponse.json({ success: true, bookingRef })
}
