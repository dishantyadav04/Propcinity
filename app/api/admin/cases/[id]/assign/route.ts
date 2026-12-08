import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'

const assignSchema = z.object({
  advisor_id: z.string().uuid(),
})

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid case id' }, { status: 400 })
  }

  const body = await req.json().catch(() => null)
  const parsed = assignSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'advisor_id is required' }, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { data: advisor } = await supabase
    .from('advisors')
    .select('id, name, is_active')
    .eq('id', parsed.data.advisor_id)
    .maybeSingle()

  if (!advisor || !advisor.is_active) {
    return NextResponse.json({ error: 'Active advisor not found' }, { status: 404 })
  }

  const now = new Date().toISOString()
  const { data: updated, error } = await supabase
    .from('cases')
    .update({ advisor_id: advisor.id, accepted_at: null, updated_at: now })
    .eq('id', id)
    .select('*')
    .single()

  if (error || !updated) {
    return NextResponse.json({ error: 'Could not assign case' }, { status: 500 })
  }

  await supabase.from('case_events').insert({
    case_id: id,
    actor_type: 'admin',
    kind: 'advisor_assigned',
    payload: { advisor_id: advisor.id, advisor_name: advisor.name },
    visible_to_buyer: true,
  })

  await logAdminAction(req, {
    action: 'case.assigned',
    entityType: 'advisor',
    entityId: id,
    summary: `Assigned case to ${advisor.name}`,
    meta: { advisor_id: advisor.id },
  })

  return NextResponse.json({ case: updated }, { headers: noStore() })
}
