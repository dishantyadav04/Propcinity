import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import {
  encryptAdminTotpSecret,
  generateAdminRecoveryCodes,
  generateAdminTotpSecret,
  hashAdminPassword,
  hashAdminRecoveryCode,
  requireAdminSession,
  revokeAllAdminSessions,
  validateAdminPasswordStrength,
} from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { logAdminAction } from '@/lib/admin-audit-server'
import { noStore } from '@/lib/cache-control'
import { logger } from '@/lib/logger'

const createAdminSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200),
  password: z.string().min(12).max(128),
  role: z.enum(['super_admin', 'editor', 'viewer']).default('editor'),
})

const patchAdminSchema = z.object({
  id: z.string().uuid(),
  role: z.enum(['super_admin', 'editor', 'viewer']).optional(),
  is_active: z.boolean().optional(),
  revoke_sessions: z.boolean().optional(),
})

/**
 * GET /api/admin/admins
 * Lists per-admin accounts (super_admin only). Never returns password hashes or TOTP secrets.
 */
export async function GET(request: NextRequest) {
  const session = await requireAdminSession(request, ['super_admin'])
  if (!session) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: noStore() })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503, headers: noStore() })
  }

  const { data, error } = await supabase
    .from('admin_users')
    .select('id, name, email, role, is_active, totp_enabled, totp_enabled_at, last_login_at, created_at')
    .order('created_at', { ascending: false })

  if (error) {
    logger.error('Failed to list admin accounts', { error: error.message })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500, headers: noStore() })
  }

  return NextResponse.json({ admins: data ?? [] }, { headers: noStore() })
}

/**
 * POST /api/admin/admins
 * Provision a new per-admin account with scrypt password hash, encrypted TOTP secret,
 * and one-time recovery codes (returned once at creation time). Super-admin only.
 */
export async function POST(request: NextRequest) {
  const session = await requireAdminSession(request, ['super_admin'])
  if (!session) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: noStore() })
  }

  const body = await request.json().catch(() => null)
  const parsed = createAdminSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid admin account payload' },
      { status: 400, headers: noStore() },
    )
  }

  const pwError = validateAdminPasswordStrength(parsed.data.password)
  if (pwError) {
    return NextResponse.json({ error: pwError }, { status: 400, headers: noStore() })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503, headers: noStore() })
  }

  const email = parsed.data.email.toLowerCase()
  const passwordHash = hashAdminPassword(parsed.data.password)
  const totp = generateAdminTotpSecret(email)
  const encryptedSecret = encryptAdminTotpSecret(totp.base32)

  const { data: created, error } = await supabase
    .from('admin_users')
    .insert({
      name: parsed.data.name,
      email,
      role: parsed.data.role,
      password_hash: passwordHash,
      totp_secret_encrypted: encryptedSecret,
      totp_enabled: true,
      totp_enabled_at: new Date().toISOString(),
      is_active: true,
    })
    .select('id, name, email, role, is_active, totp_enabled, created_at')
    .single()

  if (error || !created) {
    const code = (error as { code?: string } | null)?.code
    if (code === '23505') {
      return NextResponse.json({ error: 'An admin account with this email already exists' }, { status: 409, headers: noStore() })
    }
    logger.error('Failed to create admin account', { error: error?.message })
    return NextResponse.json({ error: 'Failed to create admin account' }, { status: 500, headers: noStore() })
  }

  const recoveryCodes = generateAdminRecoveryCodes(8)
  const codeRows = recoveryCodes.map((code) => ({
    admin_id: created.id,
    code_hash: hashAdminRecoveryCode(String(created.id), code),
  }))
  await supabase.from('admin_recovery_codes').insert(codeRows)

  await logAdminAction(request, {
    action: 'admin_user.created',
    entityType: 'setting',
    entityId: String(created.id),
    summary: `Created ${parsed.data.role} admin account for ${parsed.data.name}`,
    meta: { role: parsed.data.role },
  })

  return NextResponse.json(
    {
      admin: created,
      totpUri: totp.uri,
      recoveryCodes,
    },
    { status: 201, headers: noStore() },
  )
}

/**
 * PATCH /api/admin/admins
 * Update an admin's role or active status, bumping session_version and revoking Redis sessions
 * immediately on deactivation, role change, or explicit revocation. Super-admin only.
 */
export async function PATCH(request: NextRequest) {
  const session = await requireAdminSession(request, ['super_admin'])
  if (!session) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: noStore() })
  }

  const body = await request.json().catch(() => null)
  const parsed = patchAdminSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid update payload' }, { status: 400, headers: noStore() })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503, headers: noStore() })
  }

  const { data: existing, error: fetchErr } = await supabase
    .from('admin_users')
    .select('id, name, role, is_active, session_version')
    .eq('id', parsed.data.id)
    .maybeSingle()

  if (fetchErr || !existing) {
    return NextResponse.json({ error: 'Admin account not found' }, { status: 404, headers: noStore() })
  }

  const shouldRevoke =
    Boolean(parsed.data.revoke_sessions) ||
    parsed.data.is_active === false ||
    (parsed.data.role !== undefined && parsed.data.role !== existing.role)

  const update: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  }
  if (parsed.data.role !== undefined) update.role = parsed.data.role
  if (parsed.data.is_active !== undefined) update.is_active = parsed.data.is_active
  if (shouldRevoke) update.session_version = Number(existing.session_version) + 1

  const { data: updated, error: updateErr } = await supabase
    .from('admin_users')
    .update(update)
    .eq('id', parsed.data.id)
    .select('id, name, email, role, is_active, session_version')
    .single()

  if (updateErr || !updated) {
    logger.error('Failed to update admin account', { error: updateErr?.message, id: parsed.data.id })
    return NextResponse.json({ error: 'Failed to update admin account' }, { status: 500, headers: noStore() })
  }

  if (shouldRevoke) {
    await revokeAllAdminSessions(String(existing.id))
  }

  await logAdminAction(request, {
    action: 'admin_user.updated',
    entityType: 'setting',
    entityId: String(existing.id),
    summary: `Updated admin account ${existing.name}`,
    meta: { revoked: shouldRevoke, role: updated.role, is_active: updated.is_active },
  })

  return NextResponse.json({ admin: updated }, { headers: noStore() })
}
