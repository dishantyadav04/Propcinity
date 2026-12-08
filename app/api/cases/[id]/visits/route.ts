import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerSupabaseClient, createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'

const visitSchema = z.object({
  project_name: z.string().trim().min(2).max(160),
  preferred_date: z.string().trim().min(4).max(40),
  preferred_time: z.string().trim().min(2).max(40),
  notes: z.string().trim().max(500).optional(),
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

  const parsed = visitSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid visit details' }, { status: 400 })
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

  const { data: event, error } = await admin
    .from('case_events')
    .insert({
      case_id: id,
      actor_type: 'buyer',
      actor_id: user.id,
      kind: 'site_visit_requested',
      payload: parsed.data,
      visible_to_buyer: true,
    })
    .select('*')
    .single()

  if (error || !event) {
    return NextResponse.json({ error: 'Could not schedule visit' }, { status: 500 })
  }

  await admin.from('cases').update({ updated_at: new Date().toISOString() }).eq('id', id)

  return NextResponse.json({ event }, { status: 201, headers: noStore() })
}
