import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'

/**
 * Non-destructive Lead -> Case conversion: creates a cases row linked via source_lead_id
 * while preserving the original leads record and lead_activities history completely intact.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid lead id' }, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { data: lead } = await supabase.from('leads').select('*').eq('id', id).maybeSingle()
  if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 })
  if (!lead.user_id) {
    return NextResponse.json(
      { error: 'Lead has no linked buyer account yet. Ask the buyer to sign in before converting to a Case.' },
      { status: 400 },
    )
  }

  const { data: existing } = await supabase
    .from('cases')
    .select('*')
    .eq('source_lead_id', id)
    .maybeSingle()
  if (existing) {
    return NextResponse.json({ case: existing, alreadyConverted: true }, { headers: noStore() })
  }

  const paymentMode = lead.finance_type === 'self_funded' ? 'cash' : 'loan'
  const { data: created, error } = await supabase
    .from('cases')
    .insert({
      buyer_id: lead.user_id,
      advisor_id: lead.assigned_to ?? null,
      source_lead_id: lead.id,
      stage: 'assigned',
      payment_mode: paymentMode,
      property_type: 'flat',
      city: lead.city ?? 'Pune',
      budget_min: lead.budget_min ?? null,
      budget_max: lead.budget_max ?? null,
      summary: {
        buyer_name: lead.name,
        booking_ref: lead.booking_ref ?? null,
        converted_from_lead_id: lead.id,
      },
    })
    .select('*')
    .single()

  if (error || !created) {
    console.error('[admin/leads/convert-to-case] failed:', error?.code)
    return NextResponse.json({ error: 'Could not convert lead to case' }, { status: 500 })
  }

  await supabase.from('case_events').insert({
    case_id: created.id,
    actor_type: 'admin',
    kind: 'converted_from_lead',
    payload: { lead_id: lead.id },
    visible_to_buyer: false,
  })

  await logAdminAction(req, {
    action: 'lead.converted_to_case',
    entityType: 'lead',
    entityId: lead.id,
    summary: `Converted lead ${lead.id} into case ${created.id}`,
    meta: { case_id: created.id },
  })

  return NextResponse.json({ case: created }, { status: 201, headers: noStore() })
}
