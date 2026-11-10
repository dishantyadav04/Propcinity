import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'
import { shallowDiff } from '@/lib/audit'

const advisorSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(20).nullable().optional(),
  email: z.string().trim().email().max(200).nullable().optional(),
  is_active: z.boolean().optional(),
})

const patchSchema = advisorSchema.partial().extend({ id: z.string().uuid() })

export async function GET(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { data, error } = await supabase
    .from('advisors')
    .select('*')
    .order('is_active', { ascending: false })
    .order('name', { ascending: true })

  if (error) {
    console.error('[admin/advisors] query error:', error)
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  return NextResponse.json({ advisors: data ?? [] }, { headers: noStore() })
}

export async function POST(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => null)
  const parsed = advisorSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid advisor' }, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { data, error } = await supabase
    .from('advisors')
    .insert({
      name: parsed.data.name,
      phone: parsed.data.phone ?? null,
      email: parsed.data.email ?? null,
      is_active: parsed.data.is_active ?? true,
    })
    .select()
    .single()

  if (error) {
    console.error('[admin/advisors] insert error:', error)
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  await logAdminAction(req, {
    action: 'advisor.created',
    entityType: 'advisor',
    entityId: data.id,
    summary: `Added advisor ${data.name}`,
    meta: { phone: data.phone ?? null, email: data.email ?? null },
    diff: shallowDiff(null, parsed.data as Record<string, unknown>),
  })

  return NextResponse.json({ advisor: data }, { headers: noStore() })
}

export async function PATCH(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => null)
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid advisor' }, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { id, ...patch } = parsed.data
  const update: Record<string, unknown> = {}
  if (patch.name !== undefined) update.name = patch.name
  if (patch.phone !== undefined) update.phone = patch.phone
  if (patch.email !== undefined) update.email = patch.email
  if (patch.is_active !== undefined) update.is_active = patch.is_active

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: 'No changes' }, { status: 400 })
  }

  const { data: before } = await supabase
    .from('advisors')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { data, error } = await supabase
    .from('advisors')
    .update(update)
    .eq('id', id)
    .select()
    .single()

  if (error) {
    console.error('[admin/advisors] update error:', error)
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  const changed = Object.keys(update)
  const onlyActive = changed.length === 1 && changed[0] === 'is_active'
  const action = onlyActive
    ? (data.is_active ? 'advisor.reactivated' : 'advisor.deactivated')
    : 'advisor.updated'

  await logAdminAction(req, {
    action,
    entityType: 'advisor',
    entityId: id,
    summary: action === 'advisor.deactivated'
      ? `Deactivated advisor ${data.name}`
      : action === 'advisor.reactivated'
        ? `Reactivated advisor ${data.name}`
        : `Updated advisor ${data.name} (${changed.join(', ')})`,
    meta: { changed, patch },
    diff: shallowDiff(
      before
        ? Object.fromEntries(
            Object.keys(update).map((key) => [
              key,
              (before as Record<string, unknown>)[key],
            ]),
          )
        : null,
      update,
    ),
  })

  return NextResponse.json({ advisor: data }, { headers: noStore() })
}
