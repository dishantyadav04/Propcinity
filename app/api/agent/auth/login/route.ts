import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import {
  AGENT_PRE_AUTH_COOKIE,
  AGENT_PRE_AUTH_MAX_AGE,
  agentCookieOptions,
  createPreAuthToken,
  isAgentCryptoConfigured,
  verifyAgentPassword,
} from '@/lib/agent-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import {
  agentLoginAccountLimiter,
  agentLoginIpLimiter,
  checkRateLimit,
  getClientIp,
} from '@/lib/rate-limit'
import { noStore } from '@/lib/cache-control'
import { sendAgentSecurityAlert } from '@/lib/resend'
import { logger } from '@/lib/logger'

const loginSchema = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(1).max(128),
})

/**
 * POST /api/agent/auth/login (Step 1 of 2)
 * Verifies email + scrypt password, enforces dual IP + account rate limits,
 * and issues a 5-minute httpOnly `agent_pre_auth` cookie so Step 2 (TOTP)
 * never has to transmit the password again.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const ipLimit = await checkRateLimit(agentLoginIpLimiter, `agent-login-ip:${ip}`)
  if (ipLimit.limited) {
    return NextResponse.json(
      { error: 'Too many login attempts. Try again in 15 minutes.' },
      { status: 429, headers: noStore() },
    )
  }

  if (!isAgentCryptoConfigured()) {
    return NextResponse.json(
      { error: 'Agent portal login is not configured.' },
      { status: 503, headers: noStore() },
    )
  }

  const body = await request.json().catch(() => null)
  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid email or password.' },
      { status: 401, headers: noStore() },
    )
  }

  const emailNormalized = parsed.data.email.trim().toLowerCase()
  const accountLimit = await checkRateLimit(
    agentLoginAccountLimiter,
    `agent-login-email:${emailNormalized}`,
  )
  if (accountLimit.limited) {
    await sendAgentSecurityAlert({
      subject: 'Repeated failed agent login attempts',
      agentName: emailNormalized,
      agentEmail: emailNormalized,
      detail: 'Account rate limit triggered after multiple failed password attempts.',
      ip,
    })
    return NextResponse.json(
      { error: 'Too many login attempts for this account. Try again in 15 minutes.' },
      { status: 429, headers: noStore() },
    )
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Config error' }, { status: 500, headers: noStore() })
  }

  const { data: advisor } = await supabase
    .from('advisors')
    .select(
      'id, name, email, is_active, portal_status, password_hash, totp_enabled, totp_secret_encrypted, can_access_loan, can_access_property',
    )
    .eq('email_normalized', emailNormalized)
    .maybeSingle()

  // Uniform error response to prevent account enumeration
  if (
    !advisor ||
    !advisor.is_active ||
    advisor.portal_status !== 'active' ||
    !advisor.password_hash ||
    !verifyAgentPassword(parsed.data.password, String(advisor.password_hash))
  ) {
    logger.warn(`[agent-auth] Failed password login for ${emailNormalized} from ${ip}`)
    return NextResponse.json(
      { error: 'Invalid email or password.' },
      { status: 401, headers: noStore() },
    )
  }

  if (!advisor.totp_enabled || !advisor.totp_secret_encrypted) {
    return NextResponse.json(
      { error: 'Two-factor authentication is not enrolled. Ask an admin to send a setup link.' },
      { status: 403, headers: noStore() },
    )
  }

  if (!advisor.can_access_loan && !advisor.can_access_property) {
    return NextResponse.json(
      { error: 'No workspace roles are assigned to this account.' },
      { status: 403, headers: noStore() },
    )
  }

  try {
    const preAuthNonce = await createPreAuthToken(String(advisor.id))
    const response = NextResponse.json(
      { requireTotp: true, agentName: advisor.name },
      { headers: noStore() },
    )
    response.cookies.set(
      AGENT_PRE_AUTH_COOKIE,
      preAuthNonce,
      agentCookieOptions(AGENT_PRE_AUTH_MAX_AGE),
    )
    return response
  } catch (err) {
    logger.error('[agent-auth] Pre-auth token creation failed:', { detail: err })
    return NextResponse.json(
      { error: 'Session store unavailable. Try again in a moment.' },
      { status: 503, headers: noStore() },
    )
  }
}
