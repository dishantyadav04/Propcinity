// app/api/admin/auth/route.ts
import { NextRequest, NextResponse } from 'next/server'
import {
  ADMIN_COOKIE_MAX_AGE,
  ADMIN_COOKIE_NAME,
  type AdminRole,
  checkAdminPassword,
  decryptAdminTotpSecret,
  generateAdminUserSessionToken,
  generateSessionToken,
  hashAdminRecoveryCode,
  isTotpEnabled,
  storeSessionToken,
  verifyAdminPassword,
  verifyAdminUserTotpCodeOnce,
  verifyTotpCodeOnce,
} from '@/lib/admin-auth'
import { adminLoginLimiter, checkRateLimit, getClientIp } from '@/lib/rate-limit'
import { isRedisConfigured } from '@/lib/redis'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { logger } from '@/lib/logger'

function setAdminSessionCookie(response: NextResponse, token: string): NextResponse {
  response.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: ADMIN_COOKIE_MAX_AGE,
    path: '/',
  })
  return response
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const ipLimit = await checkRateLimit(adminLoginLimiter, `admin-login:${ip}`)
  if (ipLimit.limited) {
    return NextResponse.json(
      { error: 'Too many login attempts. Try again in 15 minutes.' },
      { status: 429 },
    )
  }

  const body = (await request.json().catch(() => ({}))) as {
    email?: unknown
    password?: unknown
    totpCode?: unknown
    recoveryCode?: unknown
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const totpCode = typeof body.totpCode === 'string' ? body.totpCode.trim() : ''
  const recoveryCode = typeof body.recoveryCode === 'string' ? body.recoveryCode.trim() : ''

  if (!password) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // ── Per-admin account login (preferred) ────────────────────────
  if (email) {
    const accountLimit = await checkRateLimit(adminLoginLimiter, `admin-login:email:${email}`)
    if (accountLimit.limited) {
      return NextResponse.json(
        { error: 'Too many login attempts for this account. Try again in 15 minutes.' },
        { status: 429 },
      )
    }

    const supabase = createAdminSupabaseClient()
    if (!supabase) {
      return NextResponse.json({ error: 'Admin login is not configured' }, { status: 503 })
    }

    const { data: admin, error } = await supabase
      .from('admin_users')
      .select('id, name, email, role, password_hash, totp_secret_encrypted, totp_enabled, is_active, session_version')
      .eq('email_normalized', email)
      .maybeSingle()

    if (error || !admin || !admin.is_active || !verifyAdminPassword(password, admin.password_hash)) {
      logger.warn('Failed per-admin login attempt', { route: '/api/admin/auth', ip })
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!admin.totp_enabled && process.env.NODE_ENV === 'production') {
      logger.error('Admin account missing TOTP enrollment in production', {
        route: '/api/admin/auth',
        adminId: admin.id,
      })
      return NextResponse.json({ error: 'Two-factor authentication is not enrolled for this account' }, { status: 503 })
    }

    if (admin.totp_enabled) {
      if (!totpCode && !recoveryCode) {
        return NextResponse.json({ requireTotp: true }, { status: 200 })
      }

      let secondFactorOk = false
      if (totpCode && admin.totp_secret_encrypted) {
        try {
          const plainSecret = decryptAdminTotpSecret(admin.totp_secret_encrypted)
          secondFactorOk = await verifyAdminUserTotpCodeOnce(admin.id, plainSecret, totpCode)
        } catch (err) {
          logger.error('Failed to decrypt admin TOTP secret', { err, adminId: admin.id })
          return NextResponse.json({ error: 'Authentication configuration error' }, { status: 503 })
        }
      } else if (recoveryCode) {
        const codeHash = hashAdminRecoveryCode(admin.id, recoveryCode)
        const { data: matched } = await supabase
          .from('admin_recovery_codes')
          .update({ used_at: new Date().toISOString() })
          .eq('admin_id', admin.id)
          .eq('code_hash', codeHash)
          .is('used_at', null)
          .select('id')
          .maybeSingle()
        secondFactorOk = Boolean(matched?.id)
      }

      if (!secondFactorOk) {
        logger.warn('Failed per-admin 2FA attempt', { route: '/api/admin/auth', ip, adminId: admin.id })
        return NextResponse.json({ error: 'Invalid authenticator or recovery code' }, { status: 401 })
      }
    }

    if (process.env.NODE_ENV === 'production' && !isRedisConfigured()) {
      logger.error('UPSTASH_REDIS_REST_URL/TOKEN missing — cannot issue admin session')
      return NextResponse.json(
        { error: 'Server misconfigured: session store unavailable. Check Redis env vars.' },
        { status: 503 },
      )
    }

    const { token } = generateAdminUserSessionToken({
      adminId: String(admin.id),
      sessionVersion: Number(admin.session_version),
      role: admin.role as AdminRole,
    })

    if (!(await storeSessionToken(token))) {
      return NextResponse.json(
        { error: 'Could not start a session. Try again in a moment.' },
        { status: 503 },
      )
    }

    await supabase
      .from('admin_users')
      .update({ last_login_at: new Date().toISOString() })
      .eq('id', admin.id)

    logger.info('Successful per-admin login', {
      route: '/api/admin/auth',
      ip,
      adminId: admin.id,
      role: admin.role,
    })

    return setAdminSessionCookie(
      NextResponse.json({
        success: true,
        admin: { id: admin.id, name: admin.name, role: admin.role },
      }),
      token,
    )
  }

  // ── Legacy break-glass password + TOTP login ───────────────────
  if (!process.env.ADMIN_PASSWORD) {
    logger.error('ADMIN_PASSWORD is not configured', { route: '/api/admin/auth' })
    return NextResponse.json({ error: 'Admin login is not configured' }, { status: 503 })
  }

  if (!checkAdminPassword(password)) {
    logger.warn('Failed break-glass admin password attempt', { route: '/api/admin/auth', ip })
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const totpConfigured = isTotpEnabled()
  if (!totpConfigured && process.env.NODE_ENV === 'production') {
    logger.error('ADMIN_TOTP_SECRET missing in production — break-glass admin login disabled')
    return NextResponse.json({ error: 'Admin login is not configured' }, { status: 503 })
  }
  if (totpConfigured) {
    if (!totpCode) {
      return NextResponse.json({ requireTotp: true }, { status: 200 })
    }
    if (!(await verifyTotpCodeOnce(totpCode))) {
      logger.warn('Failed break-glass admin TOTP attempt', { route: '/api/admin/auth', ip })
      return NextResponse.json({ error: 'Invalid authenticator code' }, { status: 401 })
    }
  }

  logger.info('Successful break-glass admin login', { route: '/api/admin/auth', ip })

  if (process.env.NODE_ENV === 'production' && !isRedisConfigured()) {
    logger.error('UPSTASH_REDIS_REST_URL/TOKEN missing — cannot issue a valid admin session')
    return NextResponse.json(
      { error: 'Server misconfigured: session store unavailable. Check Redis env vars.' },
      { status: 503 },
    )
  }

  const token = generateSessionToken()
  if (!(await storeSessionToken(token))) {
    return NextResponse.json(
      { error: 'Could not start a session. Try again in a moment.' },
      { status: 503 },
    )
  }

  return setAdminSessionCookie(NextResponse.json({ success: true }), token)
}
