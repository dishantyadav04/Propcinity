import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'
import { advisorInviteLimiter, checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { STAFF_ROLES, SPECIALISATIONS } from '@/types/advisor'

const inviteSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  phone: z.string().trim().max(20).nullable().optional(),
  staff_role: z.enum(STAFF_ROLES).default('advisor'),
  languages: z.array(z.string().trim().min(2).max(30)).max(8).default([]),
  cities: z.array(z.string().trim().min(2).max(60)).max(5).default(['Pune']),
  specialisations: z.array(z.enum(SPECIALISATIONS)).max(6).default([]),
  budget_min: z.number().nonnegative().nullable().optional(),
  budget_max: z.number().nonnegative().nullable().optional(),
  max_active_cases: z.number().int().min(1).max(100).default(30),
  bio: z.string().trim().max(500).nullable().optional(),
})

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const rate = await checkRateLimit(advisorInviteLimiter, getClientIp(req))
  if (rate.limited) {
    return NextResponse.json(
      { error: 'Too many invite requests', retryAfter: rate.retryAfter },
      { status: 429, headers: noStore() },
    )
  }

  const body = await req.json().catch(() => null)
  const parsed = inviteSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid advisor' }, { status: 400 })
  }
  const a = parsed.data

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const siteUrl =
    process.env.NEXT_PUBLIC_ADVISOR_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    'https://propcinity.in'

  const { data: invited, error: inviteError } = await supabase.auth.admin.inviteUserByEmail(
    a.email,
    {
      redirectTo: `${siteUrl.replace(/\/$/, '')}/advisor/accept-invite`,
      data: { name: a.name },
    },
  )

  if (inviteError || !invited?.user) {
    // Most common cause: email already belongs to a buyer account; never convert a buyer silently.
    console.error('[admin/advisors/invite] invite failed:', inviteError?.message ?? 'unknown')
    return NextResponse.json(
      { error: 'Could not invite this email. Use a work email that is not already registered.' },
      { status: 409 },
    )
  }

  const userId = invited.user.id

  // Role claim lives in app_metadata, which users cannot edit.
  const { error: roleError } = await supabase.auth.admin.updateUserById(userId, {
    app_metadata: { role: 'advisor', staff_role: a.staff_role },
  })
  if (roleError) {
    await supabase.auth.admin.deleteUser(userId)
    return NextResponse.json({ error: 'Could not set advisor role' }, { status: 500 })
  }

  const payload = {
    user_id: userId,
    name: a.name,
    email: a.email,
    phone: a.phone ?? null,
    staff_role: a.staff_role,
    languages: a.languages,
    cities: a.cities,
    specialisations: a.specialisations,
    budget_min: a.budget_min ?? null,
    budget_max: a.budget_max ?? null,
    max_active_cases: a.max_active_cases,
    bio: a.bio ?? null,
    is_active: true,
    invited_at: new Date().toISOString(),
  }

  // Case-insensitive lookup handles the expression unique index advisors_email_lower_idx safely.
  const { data: existing } = await supabase
    .from('advisors')
    .select('id')
    .ilike('email', a.email)
    .maybeSingle()

  const dbRes = existing?.id
    ? await supabase
        .from('advisors')
        .update(payload)
        .eq('id', existing.id)
        .select('id, name, staff_role, is_active, invited_at')
        .single()
    : await supabase
        .from('advisors')
        .insert(payload)
        .select('id, name, staff_role, is_active, invited_at')
        .single()

  if (dbRes.error || !dbRes.data) {
    console.error('[admin/advisors/invite] db error:', dbRes.error?.code)
    await supabase.auth.admin.deleteUser(userId)
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  await logAdminAction(req, {
    action: 'advisor.invited',
    entityType: 'advisor',
    entityId: dbRes.data.id,
    summary: `Invited ${a.staff_role} ${dbRes.data.name}`,
    meta: { staff_role: a.staff_role, cities: a.cities, max_active_cases: a.max_active_cases },
  })

  return NextResponse.json({ advisor: dbRes.data }, { status: 201, headers: noStore() })
}
