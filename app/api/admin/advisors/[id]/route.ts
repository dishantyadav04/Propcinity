import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'
import { shallowDiff } from '@/lib/audit'
import { OPEN_CASE_STAGES, SPECIALISATIONS, STAFF_ROLES } from '@/types/advisor'

const updateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(20).nullable().optional(),
  staff_role: z.enum(STAFF_ROLES).optional(),
  languages: z.array(z.string().trim().min(2).max(30)).max(8).optional(),
  cities: z.array(z.string().trim().min(2).max(60)).max(5).optional(),
  specialisations: z.array(z.enum(SPECIALISATIONS)).max(6).optional(),
  budget_min: z.number().nonnegative().nullable().optional(),
  budget_max: z.number().nonnegative().nullable().optional(),
  max_active_cases: z.number().int().min(1).max(100).optional(),
  bio: z.string().trim().max(500).nullable().optional(),
  is_active: z.boolean().optional(),
})

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid advisor id' }, { status: 400 })
  }

  const body = await req.json().catch(() => null)
  const parsed = updateSchema.safeParse(body)
  if (!parsed.success || Object.keys(parsed.data).length === 0) {
    return NextResponse.json({ error: 'Invalid update payload' }, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { data: before, error: loadErr } = await supabase
    .from('advisors')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (loadErr || !before) {
    return NextResponse.json({ error: 'Advisor not found' }, { status: 404 })
  }

  const patch = parsed.data

  // Sync auth ban / unban and app_metadata role claim when user_id exists
  if (before.user_id) {
    const authPatch: Record<string, unknown> = {}
    if (patch.is_active === false) {
      authPatch.ban_duration = '876000h'
    } else if (patch.is_active === true) {
      authPatch.ban_duration = 'none'
    }
    if (patch.staff_role !== undefined) {
      authPatch.app_metadata = { role: 'advisor', staff_role: patch.staff_role }
    }
    if (Object.keys(authPatch).length > 0) {
      const { error: authErr } = await supabase.auth.admin.updateUserById(
        before.user_id,
        authPatch,
      )
      if (authErr) {
        console.error('[admin/advisors/[id]] auth update failed:', authErr.message)
        return NextResponse.json({ error: 'Could not update auth account' }, { status: 500 })
      }
    }
  }

  const { data: updated, error: dbErr } = await supabase
    .from('advisors')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single()

  if (dbErr || !updated) {
    console.error('[admin/advisors/[id]] update failed:', dbErr?.code)
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  // On deactivation, return open cases so the admin can immediately reassign them
  let openCases: Array<{ id: string; stage: string; city: string | null }> = []
  if (patch.is_active === false) {
    const { data: cases } = await supabase
      .from('cases')
      .select('id, stage, city')
      .eq('advisor_id', id)
      .in('stage', OPEN_CASE_STAGES)
    openCases = (cases ?? []) as Array<{ id: string; stage: string; city: string | null }>
  }

  await logAdminAction(req, {
    action:
      patch.is_active === false
        ? 'advisor.deactivated'
        : patch.is_active === true
          ? 'advisor.reactivated'
          : 'advisor.updated',
    entityType: 'advisor',
    entityId: id,
    summary: `Updated advisor ${updated.name}`,
    meta: { changed: Object.keys(patch), openCasesCount: openCases.length },
    diff: shallowDiff(
      Object.fromEntries(Object.keys(patch).map((k) => [k, (before as Record<string, unknown>)[k]])),
      patch as Record<string, unknown>,
    ),
  })

  return NextResponse.json({ advisor: updated, openCases }, { headers: noStore() })
}
