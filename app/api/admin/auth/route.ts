// app/api/admin/auth/route.ts
import { NextRequest, NextResponse } from 'next/server'
import {
  checkAdminPassword,
  verifyTotpCodeOnce,
  isTotpEnabled,
  ADMIN_COOKIE_NAME,
  ADMIN_COOKIE_MAX_AGE,
  generateSessionToken,
  storeSessionToken,
} from '@/lib/admin-auth'
import { adminLoginLimiter, getClientIp, checkRateLimit } from '@/lib/rate-limit'
import { isRedisConfigured } from '@/lib/redis'

export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const loginResult = await checkRateLimit(adminLoginLimiter, `admin-login:${ip}`)
  if (loginResult.limited) {
    return NextResponse.json(
      { error: 'Too many login attempts. Try again in 15 minutes.' },
      { status: 429 }
    )
  }

  const body = await request.json().catch(() => ({}))
  const { password, totpCode } = body

  if (!process.env.ADMIN_PASSWORD) {
    console.error('[admin-auth] ADMIN_PASSWORD is not configured')
    return NextResponse.json({ error: 'Admin login is not configured' }, { status: 503 })
  }

  // Step 1: Password check
  if (typeof password !== 'string' || !password || !checkAdminPassword(password)) {
    console.warn(`[admin-auth] Failed password attempt from ${ip} at ${new Date().toISOString()}`)
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Step 2: TOTP — mandatory in production. Never allow password-only admin login there.
  const totpConfigured = isTotpEnabled()
  if (!totpConfigured && process.env.NODE_ENV === 'production') {
    console.error('[admin-auth] ADMIN_TOTP_SECRET missing in production — admin login disabled')
    return NextResponse.json({ error: 'Admin login is not configured' }, { status: 503 })
  }
  if (totpConfigured) {
    if (!totpCode) {
      return NextResponse.json({ requireTotp: true }, { status: 200 })
    }
    if (!(await verifyTotpCodeOnce(String(totpCode)))) {
      console.warn(`[admin-auth] Failed TOTP attempt from ${ip} at ${new Date().toISOString()}`)
      return NextResponse.json({ error: 'Invalid authenticator code' }, { status: 401 })
    }
  }

  console.info(`[admin-auth] Successful login from ${ip} at ${new Date().toISOString()}`)

  if (process.env.NODE_ENV === 'production' && !isRedisConfigured()) {
    console.error('[admin-auth] UPSTASH_REDIS_REST_URL/TOKEN missing — cannot issue a valid admin session')
    return NextResponse.json(
      { error: 'Server misconfigured: session store unavailable. Check Redis env vars.' },
      { status: 503 }
    )
  }

  const token = generateSessionToken()
  if (!(await storeSessionToken(token))) {
    return NextResponse.json(
      { error: 'Could not start a session. Try again in a moment.' },
      { status: 503 }
    )
  }

  const response = NextResponse.json({ success: true })
  response.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict', // matches README and the logout cookie
    maxAge: ADMIN_COOKIE_MAX_AGE,
    path: '/',
  })
  return response
}
