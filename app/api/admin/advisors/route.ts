import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { revokeAllAgentSessions } from '@/lib/agent-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'
import { shallowDiff } from '@/lib/audit'
import { logger } from '@/lib/logger'

const SAFE_ADVISOR_SELECT =
  'id, name, phone, email, is_active, can_access_loan, can_access_property, visibility_scope, portal_status, totp_enabled, totp_enabled_at, last_login_at, created_at'

const advisorSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(20).nullable().optional(),
  email: z.string().trim().email().max(200).nullable().optional(),
  is_active: z.boolean().optional(),
  can_access_loan: z.boolean().optional(),
  can_access_property: z.boolean().optional(),
  visibility_scope: z.enum(['assigned_only', 'team_pool']).optional(),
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
    .select(SAFE_ADVISOR_SELECT)
    .order('is_active', { ascending: false })
    .order('name', { ascending: true })

  if (error) {
    logger.error('[admin/advisors] query error:', { detail: error })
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

  const canAccessLoan = parsed.data.can_access_loan ?? false
  const canAccessProperty = parsed.data.can_access_property ?? true
  if (!canAccessLoan && !canAccessProperty) {
    return NextResponse.json(
      { error: 'Select at least one workspace role (Loan or Property)' },
      { status: 400 },
    )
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
      can_access_loan: canAccessLoan,
      can_access_property: canAccessProperty,
      visibility_scope: parsed.data.visibility_scope ?? 'assigned_only',
    })
    .select(SAFE_ADVISOR_SELECT)
    .single()

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        { error: 'An agent with this email already exists' },
        { status: 409 },
      )
    }
    logger.error('[admin/advisors] insert error:', { detail: error })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  await logAdminAction(req, {
    action: 'advisor.created',
    entityType: 'advisor',
    entityId: data.id,
    summary: `Added advisor ${data.name}`,
    meta: {
      phone: data.phone ?? null,
      email: data.email ?? null,
      can_access_loan: canAccessLoan,
      can_access_property: canAccessProperty,
      visibility_scope: data.visibility_scope,
    },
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
  if (patch.can_access_loan !== undefined) update.can_access_loan = patch.can_access_loan
  if (patch.can_access_property !== undefined) update.can_access_property = patch.can_access_property
  if (patch.visibility_scope !== undefined) update.visibility_scope = patch.visibility_scope

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: 'No changes' }, { status: 400 })
  }

  const { data: before } = await supabase
    .from('advisors')
    .select(`${SAFE_ADVISOR_SELECT}, session_version`)
    .eq('id', id)
    .maybeSingle()

  if (!before) {
    return NextResponse.json({ error: 'Advisor not found' }, { status: 404 })
  }

  const nextLoan =
    patch.can_access_loan !== undefined
      ? patch.can_access_loan
      : Boolean(before.can_access_loan)
  const nextProperty =
    patch.can_access_property !== undefined
      ? patch.can_access_property
      : Boolean(before.can_access_property)

  if (!nextLoan && !nextProperty) {
    return NextResponse.json(
      { error: 'An advisor must keep at least one workspace role (Loan or Property)' },
      { status: 400 },
    )
  }

  // Instant session invalidation when deactivated, roles change, or visibility narrows
  const securityChanged =
    (patch.is_active !== undefined && patch.is_active !== before.is_active) ||
    (patch.can_access_loan !== undefined && patch.can_access_loan !== before.can_access_loan) ||
    (patch.can_access_property !== undefined &&
      patch.can_access_property !== before.can_access_property) ||
    (patch.visibility_scope !== undefined && patch.visibility_scope !== before.visibility_scope)

  if (securityChanged) {
    update.session_version = Number(before.session_version ?? 1) + 1
  }

  const { data, error } = await supabase
    .from('advisors')
    .update(update)
    .eq('id', id)
    .select(SAFE_ADVISOR_SELECT)
    .single()

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        { error: 'An agent with this email already exists' },
        { status: 409 },
      )
    }
    logger.error('[admin/advisors] update error:', { detail: error })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  if (securityChanged) {
    await revokeAllAgentSessions(id)
  }

  const changed = Object.keys(update).filter((k) => k !== 'session_version')
  const onlyActive = changed.length === 1 && changed[0] === 'is_active'
  const action = onlyActive
    ? data.is_active
      ? 'advisor.reactivated'
      : 'advisor.deactivated'
    : securityChanged
      ? 'advisor.roles_changed'
      : 'advisor.updated'

  await logAdminAction(req, {
    action,
    entityType: 'advisor',
    entityId: id,
    summary:
      action === 'advisor.deactivated'
        ? `Deactivated advisor ${data.name} (sessions revoked)`
        : action === 'advisor.reactivated'
          ? `Reactivated advisor ${data.name}`
          : `Updated advisor ${data.name} (${changed.join(', ')})`,
    meta: { changed, patch, sessionsRevoked: securityChanged },
    diff: shallowDiff(
      Object.fromEntries(
        changed.map((key) => [key, (before as Record<string, unknown>)[key]]),
      ),
      Object.fromEntries(changed.map((key) => [key, update[key]])),
    ),
  })

  return NextResponse.json({ advisor: data }, { headers: noStore() })
}
