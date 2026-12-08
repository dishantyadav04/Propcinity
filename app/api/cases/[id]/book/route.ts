import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerSupabaseClient, createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'

const bookSchema = z.object({
  project_id: z.string().trim().min(1).max(120),
})

/**
 * Server-side pre-booking verification gate.
 * Rejects with 409 Conflict unless:
 *  1) A verification_summaries row exists for (case_id, project_id) with signed_off_at set by a licensed advocate.
 *  2) If status === 'red', buyer_acknowledged_at is also set.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const supabase = await createServerSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid case id' }, { status: 400 })
  }

  const parsed = bookSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'project_id is required' }, { status: 400 })
  }

  const { data: caseRow } = await supabase
    .from('cases')
    .select('id, buyer_id, stage')
    .eq('id', id)
    .maybeSingle()

  if (!caseRow || caseRow.buyer_id !== user.id) {
    return NextResponse.json({ error: 'Case not found' }, { status: 404 })
  }

  const admin = createAdminSupabaseClient()
  if (!admin) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { data: verification } = await admin
    .from('verification_summaries')
    .select('id, status, signed_off_at, buyer_acknowledged_at')
    .eq('case_id', id)
    .eq('project_id', parsed.data.project_id)
    .maybeSingle()

  if (!verification || !verification.signed_off_at) {
    return NextResponse.json(
      {
        error:
          'Pre-booking verification signed off by a human licensed advocate is required before proceeding to booking.',
      },
      { status: 409 },
    )
  }

  if (verification.status === 'red' && !verification.buyer_acknowledged_at) {
    return NextResponse.json(
      {
        error:
          'This project has red verification flags. You must explicitly acknowledge the risks before proceeding to booking.',
      },
      { status: 409 },
    )
  }

  const now = new Date().toISOString()
  const { data: updated, error } = await admin
    .from('cases')
    .update({ stage: 'book', updated_at: now })
    .eq('id', id)
    .select('*')
    .single()

  if (error || !updated) {
    return NextResponse.json({ error: 'Could not advance case to booking' }, { status: 500 })
  }

  await admin.from('case_events').insert({
    case_id: id,
    actor_type: 'buyer',
    actor_id: user.id,
    kind: 'booking_gate_cleared',
    payload: {
      project_id: parsed.data.project_id,
      verification_id: verification.id,
      verification_status: verification.status,
    },
    visible_to_buyer: true,
  })

  return NextResponse.json({ case: updated }, { headers: noStore() })
}
