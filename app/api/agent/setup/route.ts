import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import {
  AGENT_COOKIE_NAME,
  agentCookieOptions,
  buildAgentTotpUri,
  clearPendingTotpEnrollment,
  decryptTotpSecret,
  encryptTotpSecret,
  generateAgentSessionToken,
  generateAgentTotpSecret,
  generateRecoveryCodes,
  getPendingTotpEnrollment,
  hashAgentPassword,
  hashInviteToken,
  hashRecoveryCode,
  isAgentCryptoConfigured,
  storeAgentSession,
  storePendingTotpEnrollment,
  validateAgentPasswordStrength,
  verifyAgentTotpCode,
} from '@/lib/agent-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { agentSetupLimiter, checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'
import { isRedisConfigured } from '@/lib/redis'
import { logger } from '@/lib/logger'

const setupPostSchema = z.object({
  token: z.string().trim().min(16).max(256),
  password: z.string().min(12).max(128),
  totpCode: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit authenticator code'),
})

async function findValidInvite(rawToken: string) {
  const supabase = createAdminSupabaseClient()
  if (!supabase) return { error: 'Config error', status: 500 as const }

  const tokenHash = hashInviteToken(rawToken)
  const { data: advisor, error } = await supabase
    .from('advisors')
    .select(
      'id, name, email, is_active, can_access_loan, can_access_property, invite_expires_at, session_version',
    )
    .eq('invite_token_hash', tokenHash)
    .maybeSingle()

  if (error || !advisor) {
    return { error: 'This invite link is invalid or has already been used.', status: 404 as const }
  }
  if (!advisor.is_active) {
    return { error: 'This agent account has been deactivated.', status: 403 as const }
  }
  if (
    !advisor.invite_expires_at ||
    new Date(String(advisor.invite_expires_at)).getTime() < Date.now()
  ) {
    return { error: 'This invite link has expired. Ask an admin to send a new invite.', status: 410 as const }
  }
  if (!advisor.email) {
    return { error: 'Advisor email is missing. Contact an administrator.', status: 400 as const }
  }

  return { advisor, supabase }
}

/**
 * GET /api/agent/setup?token=...
 * Validates a one-time invite token and returns a pending TOTP QR URI + manual
 * setup key stored encrypted in Redis (never persisted to DB until verified).
 */
export async function GET(request: NextRequest) {
  const ip = getClientIp(request)
  const rl = await checkRateLimit(agentSetupLimiter, `agent-setup-get:${ip}`)
  if (rl.limited) {
    return NextResponse.json(
      { error: 'Too many requests. Try again shortly.' },
      { status: 429, headers: noStore() },
    )
  }

  if (!isAgentCryptoConfigured()) {
    return NextResponse.json(
      { error: 'Agent portal security keys are not configured.' },
      { status: 503, headers: noStore() },
    )
  }

  const rawToken = request.nextUrl.searchParams.get('token')?.trim() ?? ''
  if (rawToken.length < 16) {
    return NextResponse.json({ error: 'Invalid setup link.' }, { status: 400, headers: noStore() })
  }

  const found = await findValidInvite(rawToken)
  if ('error' in found) {
    return NextResponse.json({ error: found.error }, { status: found.status, headers: noStore() })
  }

  const { advisor } = found
  const advisorId = String(advisor.id)
  const email = String(advisor.email)

  let plainBase32: string
  let uri: string

  const existingPending = await getPendingTotpEnrollment(advisorId)
  if (existingPending) {
    try {
      plainBase32 = decryptTotpSecret(existingPending)
      uri = buildAgentTotpUri(plainBase32, email)
    } catch {
      const fresh = generateAgentTotpSecret(email)
      plainBase32 = fresh.base32
      uri = fresh.uri
      await storePendingTotpEnrollment(advisorId, encryptTotpSecret(plainBase32))
    }
  } else {
    const fresh = generateAgentTotpSecret(email)
    plainBase32 = fresh.base32
    uri = fresh.uri
    await storePendingTotpEnrollment(advisorId, encryptTotpSecret(plainBase32))
  }

  return NextResponse.json(
    {
      name: advisor.name,
      email,
      canAccessLoan: Boolean(advisor.can_access_loan),
      canAccessProperty: Boolean(advisor.can_access_property),
      totpUri: uri,
      totpManualKey: plainBase32,
    },
    { headers: noStore() },
  )
}

/**
 * POST /api/agent/setup
 * Completes agent onboarding: verifies strong password + first live 6-digit TOTP
 * code, saves encrypted TOTP secret & hashed password, issues 8 single-use
 * recovery codes (returned once), burns invite token, and signs the agent in.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const rl = await checkRateLimit(agentSetupLimiter, `agent-setup-post:${ip}`)
  if (rl.limited) {
    return NextResponse.json(
      { error: 'Too many setup attempts. Try again in 15 minutes.' },
      { status: 429, headers: noStore() },
    )
  }

  if (!isAgentCryptoConfigured()) {
    return NextResponse.json(
      { error: 'Agent portal security keys are not configured.' },
      { status: 503, headers: noStore() },
    )
  }
  if (process.env.NODE_ENV === 'production' && !isRedisConfigured()) {
    return NextResponse.json(
      { error: 'Session store unavailable. Contact an administrator.' },
      { status: 503, headers: noStore() },
    )
  }

  const body = await request.json().catch(() => null)
  const parsed = setupPostSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid setup details.' },
      { status: 400, headers: noStore() },
    )
  }

  const strengthError = validateAgentPasswordStrength(parsed.data.password)
  if (strengthError) {
    return NextResponse.json({ error: strengthError }, { status: 400, headers: noStore() })
  }

  const found = await findValidInvite(parsed.data.token)
  if ('error' in found) {
    return NextResponse.json({ error: found.error }, { status: found.status, headers: noStore() })
  }

  const { advisor, supabase } = found
  const advisorId = String(advisor.id)

  const pendingEncrypted = await getPendingTotpEnrollment(advisorId)
  if (!pendingEncrypted) {
    return NextResponse.json(
      { error: 'Your authenticator QR session expired. Reload the page to scan a fresh QR code.' },
      { status: 400, headers: noStore() },
    )
  }

  let plainBase32: string
  try {
    plainBase32 = decryptTotpSecret(pendingEncrypted)
  } catch {
    await clearPendingTotpEnrollment(advisorId)
    return NextResponse.json(
      { error: 'Could not verify setup secret. Reload the page and try again.' },
      { status: 400, headers: noStore() },
    )
  }

  if (!verifyAgentTotpCode(plainBase32, parsed.data.totpCode)) {
    return NextResponse.json(
      { error: 'Invalid 6-digit authenticator code. Check your phone clock and try again.' },
      { status: 400, headers: noStore() },
    )
  }

  const passwordHash = hashAgentPassword(parsed.data.password)
  const nextSessionVersion = Number(advisor.session_version ?? 1) + 1
  const now = new Date().toISOString()

  const { error: updateError } = await supabase
    .from('advisors')
    .update({
      password_hash: passwordHash,
      totp_secret_encrypted: pendingEncrypted,
      totp_enabled: true,
      totp_enabled_at: now,
      portal_status: 'active',
      invite_token_hash: null,
      invite_expires_at: null,
      last_login_at: now,
      session_version: nextSessionVersion,
    })
    .eq('id', advisorId)

  if (updateError) {
    logger.error('[agent/setup] update failed:', { detail: updateError })
    return NextResponse.json({ error: 'Could not activate account.' }, { status: 500, headers: noStore() })
  }

  // Replace recovery codes with 8 fresh single-use codes
  const recoveryCodes = generateRecoveryCodes(8)
  await supabase.from('advisor_recovery_codes').delete().eq('advisor_id', advisorId)
  const { error: recoveryErr } = await supabase.from('advisor_recovery_codes').insert(
    recoveryCodes.map((code) => ({
      advisor_id: advisorId,
      code_hash: hashRecoveryCode(advisorId, code),
    })),
  )
  if (recoveryErr) {
    logger.error('[agent/setup] recovery code insert failed:', { detail: recoveryErr })
  }

  await clearPendingTotpEnrollment(advisorId)

  const canAccessLoan = Boolean(advisor.can_access_loan)
  const canAccessProperty = Boolean(advisor.can_access_property)
  const { token, tokenId } = generateAgentSessionToken({
    advisorId,
    sessionVersion: nextSessionVersion,
    canAccessLoan,
    canAccessProperty,
  })

  if (
    !(await storeAgentSession({
      tokenId,
      advisorId,
      sessionVersion: nextSessionVersion,
      canAccessLoan,
      canAccessProperty,
    }))
  ) {
    return NextResponse.json(
      { error: 'Account activated, but could not start session. Please sign in.' },
      { status: 503, headers: noStore() },
    )
  }

  await logAdminAction(
    request,
    {
      action: 'advisor.activated',
      entityType: 'advisor',
      entityId: advisorId,
      summary: `${advisor.name} activated their agent portal account and enrolled TOTP 2FA`,
      meta: { email: advisor.email, ip },
    },
    { id: advisorId, name: String(advisor.name) },
  )

  const redirectTo =
    canAccessLoan && canAccessProperty ? '/' : canAccessLoan ? '/loan' : '/property'

  const response = NextResponse.json(
    {
      success: true,
      recoveryCodes,
      redirectTo,
    },
    { headers: noStore() },
  )
  response.cookies.set(AGENT_COOKIE_NAME, token, agentCookieOptions())
  return response
}
