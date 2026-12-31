import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAgentSession } from '@/lib/agent-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { generateBookingRef } from '@/lib/booking-ref'
import { uuidParamSchema } from '@/lib/bank-schema'
import { logAdminAction } from '@/lib/admin-audit-server'
import { logger } from '@/lib/logger'

const referLoanSchema = z.object({
  requestedLoanAmount: z.number().int().positive().max(200_000_000).optional(),
  chosenBank: z.string().trim().max(120).optional(),
  note: z.string().trim().max(500).optional(),
})

type RouteContext = { params: Promise<{ id: string }> }

/**
 * POST /api/agent/property/leads/[id]/refer-loan
 * Cross-sell handoff: creates a loan callback lead (`lead_vertical = 'loan'`)
 * from an existing property lead so the Loan Desk picks it up immediately.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  const agent = await requireAgentSession(request, 'property')
  if (!agent) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })
  }

  const { id } = await context.params
  const parsedId = uuidParamSchema.safeParse(id)
  if (!parsedId.success) {
    return NextResponse.json({ error: 'Invalid lead id' }, { status: 400, headers: noStore() })
  }

  const body = await request.json().catch(() => ({}))
  const parsed = referLoanSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid referral details' }, { status: 400, headers: noStore() })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Config error' }, { status: 500, headers: noStore() })
  }

  const { data: lead } = await supabase
    .from('leads')
    .select(
      'id, name, phone, email, user_id, project_id, city, timeline, budget_ready, finance_type, purpose, intent_score, intent_label, assigned_to',
    )
    .eq('id', parsedId.data)
    .eq('lead_vertical', 'property')
    .maybeSingle()

  if (!lead) {
    return NextResponse.json({ error: 'Property lead not found' }, { status: 404, headers: noStore() })
  }
  if (lead.assigned_to !== agent.id) {
    return NextResponse.json(
      { error: 'You can only refer leads assigned to you.' },
      { status: 403, headers: noStore() },
    )
  }

  const bookingRef = generateBookingRef()
  const now = new Date().toISOString()

  const { data: loanLead, error: insertError } = await supabase
    .from('leads')
    .insert({
      lead_vertical: 'loan',
      project_id: lead.project_id,
      user_id: lead.user_id,
      name: lead.name,
      phone: lead.phone,
      email: lead.email,
      city: lead.city,
      timeline: lead.timeline ?? 'within_3_months',
      budget_ready: lead.budget_ready ?? 'yes_partial',
      finance_type: 'loan_not_applied',
      decision_maker: 'myself',
      purpose: lead.purpose ?? 'self_use',
      intent_score: lead.intent_score ?? 70,
      intent_label: lead.intent_label ?? 'hot',
      trigger_source: 'loans_advisor_property_referral',
      journey_stage: 'consultation_requested',
      status: 'new',
      next_follow_up_at: now,
      booking_ref: bookingRef,
      requested_loan_amount: parsed.data.requestedLoanAmount ?? null,
      chosen_bank: parsed.data.chosenBank || null,
    })
    .select('id, booking_ref')
    .single()

  if (insertError || !loanLead) {
    logger.error('[agent/property/refer-loan] insert error:', { detail: insertError })
    return NextResponse.json({ error: 'Could not create loan referral' }, { status: 500, headers: noStore() })
  }

  const noteBody = [
    `Referred to Loan Desk (Ref ${bookingRef}).`,
    parsed.data.requestedLoanAmount
      ? `Requested loan: Rs ${parsed.data.requestedLoanAmount.toLocaleString('en-IN')}.`
      : null,
    parsed.data.chosenBank ? `Preferred lender: ${parsed.data.chosenBank}.` : null,
    parsed.data.note || null,
  ]
    .filter(Boolean)
    .join(' ')

  await Promise.all([
    supabase.from('lead_activities').insert({
      lead_id: parsedId.data,
      type: 'note',
      body: noteBody,
      meta: { referredLoanLeadId: loanLead.id, bookingRef },
      actor_id: agent.id,
      actor_name: agent.name,
    }),
    supabase.from('lead_activities').insert({
      lead_id: loanLead.id,
      type: 'system',
      body: `Referred from Property Desk by ${agent.name}. ${parsed.data.note ?? ''}`.trim(),
      meta: { sourcePropertyLeadId: parsedId.data },
      actor_id: agent.id,
      actor_name: agent.name,
    }),
    logAdminAction(
      request,
      {
        action: 'lead.referred_to_loan',
        entityType: 'lead',
        entityId: parsedId.data,
        summary: `${agent.name} referred ${lead.name} to Loan Desk (${bookingRef})`,
        meta: {
          loanLeadId: loanLead.id,
          requestedLoanAmount: parsed.data.requestedLoanAmount ?? null,
          chosenBank: parsed.data.chosenBank ?? null,
        },
      },
      { id: agent.id, name: agent.name },
    ),
  ])

  return NextResponse.json(
    { success: true, loanLeadId: loanLead.id, bookingRef },
    { headers: noStore() },
  )
}
