import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getAdvisorSession } from '@/lib/advisor-auth'
import { createAdminSupabaseClient, createServerSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { CASE_STAGES } from '@/types/advisor'

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('accept') }),
  z.object({ action: z.literal('decline'), reason: z.string().trim().max(300).optional() }),
  z.object({ action: z.literal('update_stage'), stage: z.enum(CASE_STAGES) }),
  z.object({ action: z.literal('add_note'), body: z.string().trim().min(1).max(4000) }),
  z.object({ action: z.literal('send_message'), body: z.string().trim().min(1).max(4000) }),
])

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getAdvisorSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })
  }

  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid case id' }, { status: 400, headers: noStore() })
  }

  const body = await req.json().catch(() => null)
  const parsed = actionSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid action payload' }, { status: 400, headers: noStore() })
  }

  const supabase = await createServerSupabaseClient()
  const admin = createAdminSupabaseClient()
  if (!supabase || !admin) {
    return NextResponse.json({ error: 'Config error' }, { status: 500 })
  }

  // Enforce ownership via RLS-scoped user client first
  const { data: kase } = await supabase
    .from('cases')
    .select('id, advisor_id, stage, accepted_at')
    .eq('id', id)
    .maybeSingle()

  if (!kase || kase.advisor_id !== session.advisorId) {
    return NextResponse.json({ error: 'Case not found' }, { status: 404, headers: noStore() })
  }

  const data = parsed.data
  const now = new Date().toISOString()

  if (data.action === 'accept') {
    await supabase
      .from('cases')
      .update({ accepted_at: now, stage: kase.stage === 'assigned' ? 'intro' : kase.stage, updated_at: now })
      .eq('id', id)

    await admin.from('case_events').insert({
      case_id: id,
      actor_type: 'advisor',
      actor_id: session.advisorId,
      kind: 'case_accepted',
      payload: { advisor_name: session.name },
      visible_to_buyer: true,
    })

    return NextResponse.json({ accepted: true }, { headers: noStore() })
  }

  if (data.action === 'decline') {
    await admin
      .from('cases')
      .update({ advisor_id: null, accepted_at: null, stage: 'assigned', updated_at: now })
      .eq('id', id)

    await admin.from('case_events').insert({
      case_id: id,
      actor_type: 'advisor',
      actor_id: session.advisorId,
      kind: 'case_declined',
      payload: { reason: data.reason ?? 'Capacity / reassignment requested' },
      visible_to_buyer: false,
    })

    return NextResponse.json({ declined: true }, { headers: noStore() })
  }

  if (data.action === 'update_stage') {
    // Booking gate: never move to 'book' without a signed verification summary (and buyer ack if red)
    if (data.stage === 'book') {
      const { data: verifs } = await admin
        .from('verification_summaries')
        .select('id, status, signed_off_at, buyer_acknowledged_at')
        .eq('case_id', id)
      const valid = (verifs ?? []).some(
        (v) =>
          v.status !== 'pending' &&
          Boolean(v.signed_off_at) &&
          (v.status !== 'red' || Boolean(v.buyer_acknowledged_at)),
      )
      if (!valid) {
        return NextResponse.json(
          { error: 'Booking is gated until a licensed advocate signs off a verification summary (and buyer acknowledges any red flag).' },
          { status: 409, headers: noStore() },
        )
      }
    }

    await supabase
      .from('cases')
      .update({ stage: data.stage, updated_at: now })
      .eq('id', id)

    await admin.from('case_events').insert({
      case_id: id,
      actor_type: 'advisor',
      actor_id: session.advisorId,
      kind: 'stage_changed',
      payload: { from: kase.stage, to: data.stage },
      visible_to_buyer: true,
    })

    return NextResponse.json({ stage: data.stage }, { headers: noStore() })
  }

  if (data.action === 'add_note') {
    const { data: note, error } = await supabase
      .from('advisor_private_notes')
      .insert({ case_id: id, advisor_id: session.advisorId, body: data.body })
      .select('*')
      .single()
    if (error) return NextResponse.json({ error: 'Could not save note' }, { status: 500 })
    return NextResponse.json({ note }, { status: 201, headers: noStore() })
  }

  // send_message
  const { data: message, error } = await supabase
    .from('case_messages')
    .insert({
      case_id: id,
      sender_type: 'advisor',
      sender_id: session.advisorId,
      body: data.body,
    })
    .select('*')
    .single()
  if (error) return NextResponse.json({ error: 'Could not send message' }, { status: 500 })

  await admin.from('cases').update({ updated_at: now }).eq('id', id)
  return NextResponse.json({ message }, { status: 201, headers: noStore() })
}
