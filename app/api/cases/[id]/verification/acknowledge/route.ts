import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerSupabaseClient, createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'

const ackSchema = z.object({
  verification_id: z.string().uuid(),
  confirmed: z.literal(true),
})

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

  const parsed = ackSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Explicit confirmation is required' }, { status: 400 })
  }

  const { data: caseRow } = await supabase
    .from('cases')
    .select('id, buyer_id')
    .eq('id', id)
    .maybeSingle()

  if (!caseRow || caseRow.buyer_id !== user.id) {
    return NextResponse.json({ error: 'Case not found' }, { status: 404 })
  }

  const admin = createAdminSupabaseClient()
  if (!admin) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const now = new Date().toISOString()
  const { data: updated, error } = await admin
    .from('verification_summaries')
    .update({ buyer_acknowledged_at: now })
    .eq('id', parsed.data.verification_id)
    .eq('case_id', id)
    .select('*')
    .maybeSingle()

  if (error || !updated) {
    return NextResponse.json({ error: 'Verification record not found' }, { status: 404 })
  }

  await admin.from('case_events').insert({
    case_id: id,
    actor_type: 'buyer',
    actor_id: user.id,
    kind: 'verification_red_acknowledged',
    payload: { verification_id: updated.id, project_id: updated.project_id },
    visible_to_buyer: true,
  })

  return NextResponse.json({ verification: updated }, { headers: noStore() })
}
