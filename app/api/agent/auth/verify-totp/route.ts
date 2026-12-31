import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import {
  AGENT_COOKIE_NAME,
  AGENT_PRE_AUTH_COOKIE,
  agentCookieOptions,
  consumePreAuthToken,
  decryptTotpSecret,
  generateAgentSessionToken,
  hashRecoveryCode,
  readPreAuthToken,
  storeAgentSession,
  verifyAgentTotpCodeOnce,
} from '@/lib/agent-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { agentLoginIpLimiter, agentTotpLimiter, checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'
import { sendAgentSecurityAlert } from '@/lib/resend'
import { isRedisConfigured } from '@/lib/redis'
import { logger } from '@/lib/logger'

const verifySchema = z
  .object({
    totpCode: z.string().trim().optional(),
    recoveryCode: z.string().trim().optional(),
  })
  .refine((d) => Boolean(d.totpCode || d.recoveryCode), {
    message: 'Enter a 6-digit authenticator code or a recovery code.',
  })

/**
 * POST /api/agent/auth/verify-totp (Step 2 of 2)
 * Validates the `agent_pre_auth` cookie + either a replay-protected TOTP code
 * or a single-use recovery code, then mints the `agent_session` cookie.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const ipRl = await checkRateLimit(agentLoginIpLimiter, `agent-totp-ip:${ip}`)
  if (ipRl.limited) {
    return NextResponse.json(
      { error: 'Too many verification attempts. Try again in 15 minutes.' },
      { status: 429, headers: noStore() },
    )
  }

  const preAuthNonce = request.cookies.get(AGENT_PRE_AUTH_COOKIE)?.value
  if (!preAuthNonce) {
    return NextResponse.json(
      { error: 'Verification window expired. Enter your password again.' },
      { status: 401, headers: noStore() },
    )
  }

  const advisorId = await readPreAuthToken(preAuthNonce)
  if (!advisorId) {
    return NextResponse.json(
      { error: 'Verification window expired. Enter your password again.' },
      { status: 401, headers: noStore() },
    )
  }

  const rl = await checkRateLimit(agentTotpLimiter, `agent-totp:${advisorId}`)
  if (rl.limited) {
    return NextResponse.json(
      { error: 'Too many verification attempts. Try again in 15 minutes.' },
      { status: 429, headers: noStore() },
    )
  }

  const body = await request.json().catch(() => null)
  const parsed = verifySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid verification code.' },
      { status: 400, headers: noStore() },
    )
  }

  if (process.env.NODE_ENV === 'production' && !isRedisConfigured()) {
    return NextResponse.json(
      { error: 'Session store unavailable.' },
      { status: 503, headers: noStore() },
    )
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Config error' }, { status: 500, headers: noStore() })
  }

  const { data: advisor } = await supabase
    .from('advisors')
    .select(
      'id, name, email, is_active, portal_status, totp_enabled, totp_secret_encrypted, can_access_loan, can_access_property, session_version',
    )
    .eq('id', advisorId)
    .maybeSingle()

  if (
    !advisor ||
    !advisor.is_active ||
    advisor.portal_status !== 'active' ||
    !advisor.totp_enabled ||
    !advisor.totp_secret_encrypted
  ) {
    await consumePreAuthToken(preAuthNonce)
    return NextResponse.json({ error: 'Account unavailable.' }, { status: 401, headers: noStore() })
  }

  let usedRecoveryCode = false
  let verified = false

  if (parsed.data.totpCode) {
    try {
      const plainSecret = decryptTotpSecret(String(advisor.totp_secret_encrypted))
      verified = await verifyAgentTotpCodeOnce(advisorId, plainSecret, parsed.data.totpCode)
    } catch (err) {
      logger.error('[agent-auth] TOTP decryption failed:', { detail: err })
      return NextResponse.json(
        { error: 'Authenticator verification failed. Contact an admin to reset 2FA.' },
        { status: 500, headers: noStore() },
      )
    }
  } else if (parsed.data.recoveryCode) {
    const codeHash = hashRecoveryCode(advisorId, parsed.data.recoveryCode)
    const { data: matchedCode } = await supabase
      .from('advisor_recovery_codes')
      .select('id')
      .eq('advisor_id', advisorId)
      .eq('code_hash', codeHash)
      .is('used_at', null)
      .maybeSingle()

    if (matchedCode) {
      const { data: burnedRow, error: burnErr } = await supabase
        .from('advisor_recovery_codes')
        .update({ used_at: new Date().toISOString() })
        .eq('id', matchedCode.id)
        .is('used_at', null)
        .select('id')
        .maybeSingle()
      if (!burnErr && burnedRow) {
        verified = true
        usedRecoveryCode = true
      }
    }
  }

  if (!verified) {
    logger.warn(`[agent-auth] Failed TOTP/recovery verification for ${advisor.email} from ${ip}`)
    return NextResponse.json(
      {
        error: parsed.data.recoveryCode
          ? 'Invalid or already used recovery code.'
          : 'Invalid authenticator code. Try the next 6-digit code.',
      },
      { status: 401, headers: noStore() },
    )
  }

  await consumePreAuthToken(preAuthNonce)

  const canAccessLoan = Boolean(advisor.can_access_loan)
  const canAccessProperty = Boolean(advisor.can_access_property)
  const sessionVersion = Number(advisor.session_version ?? 1)

  const { token, tokenId } = generateAgentSessionToken({
    advisorId,
    sessionVersion,
    canAccessLoan,
    canAccessProperty,
  })

  if (
    !(await storeAgentSession({
      tokenId,
      advisorId,
      sessionVersion,
      canAccessLoan,
      canAccessProperty,
    }))
  ) {
    return NextResponse.json(
      { error: 'Could not start session. Try again in a moment.' },
      { status: 503, headers: noStore() },
    )
  }

  await supabase
    .from('advisors')
    .update({ last_login_at: new Date().toISOString() })
    .eq('id', advisorId)

  if (usedRecoveryCode) {
    await Promise.all([
      logAdminAction(
        request,
        {
          action: 'advisor.recovery_code_used',
          entityType: 'advisor',
          entityId: advisorId,
          summary: `${advisor.name} signed in using a single-use recovery code`,
          meta: { email: advisor.email, ip },
        },
        { id: advisorId, name: String(advisor.name) },
      ),
      sendAgentSecurityAlert({
        subject: `Recovery code used by ${advisor.name}`,
        agentName: String(advisor.name),
        agentEmail: String(advisor.email ?? ''),
        detail: 'Agent signed in using a single-use backup code. Consider resetting their 2FA if they lost their phone.',
        ip,
      }),
    ])
  }

  const redirectTo =
    canAccessLoan && canAccessProperty ? '/' : canAccessLoan ? '/loan' : '/property'

  const response = NextResponse.json(
    {
      success: true,
      redirectTo,
      usedRecoveryCode,
    },
    { headers: noStore() },
  )
  response.cookies.set(AGENT_COOKIE_NAME, token, agentCookieOptions())
  response.cookies.set(AGENT_PRE_AUTH_COOKIE, '', { ...agentCookieOptions(0), maxAge: 0 })
  return response
}
