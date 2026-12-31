import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { loanOtpSendSchema } from '@/lib/loan-application-schema'
import {
  checkRateLimit,
  getClientIp,
  loanOtpSendIpLimiter,
  loanOtpSendPhoneLimiter,
} from '@/lib/rate-limit'
import { noStore } from '@/lib/cache-control'
import { logger } from '@/lib/logger'

/**
 * POST /api/loans/otp/send
 * Sends a real SMS OTP via Supabase Phone Auth (`signInWithOtp`).
 * Dual rate-limited (per IP and per phone number) to mitigate SMS pumping.
 * Never fakes or bypasses OTP delivery.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const ipLimit = await checkRateLimit(loanOtpSendIpLimiter, `loans:otp:ip:${ip}`)
  if (ipLimit.limited) {
    return NextResponse.json(
      { error: 'Too many OTP requests. Please wait before trying again.' },
      {
        status: 429,
        headers: {
          ...noStore(),
          ...(ipLimit.retryAfter ? { 'Retry-After': String(ipLimit.retryAfter) } : {}),
        },
      },
    )
  }

  const body = await request.json().catch(() => null)
  const parsed = loanOtpSendSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Enter a valid 10-digit Indian mobile number' },
      { status: 400, headers: noStore() },
    )
  }

  const phone = parsed.data.phone
  const phoneLimit = await checkRateLimit(loanOtpSendPhoneLimiter, `loans:otp:phone:${phone}`)
  if (phoneLimit.limited) {
    return NextResponse.json(
      { error: 'Too many OTP requests for this number. Please wait 15 minutes.' },
      {
        status: 429,
        headers: {
          ...noStore(),
          ...(phoneLimit.retryAfter ? { 'Retry-After': String(phoneLimit.retryAfter) } : {}),
        },
      },
    )
  }

  const supabase = await createServerSupabaseClient()
  if (!supabase) {
    return NextResponse.json(
      { error: 'Authentication service is not configured.' },
      { status: 503, headers: noStore() },
    )
  }

  const { error } = await supabase.auth.signInWithOtp({
    phone: `+91${phone}`,
    options: {
      channel: 'sms',
      shouldCreateUser: true,
    },
  })

  if (error) {
    logger.error('[api/loans/otp/send] Supabase OTP send failed:', { detail: error.code ?? error.status ?? 'unknown' })
    const status = error.status === 429 ? 429 : 502
    return NextResponse.json(
      {
        error:
          status === 429
            ? 'Please wait before requesting another OTP.'
            : 'Could not send SMS OTP. Confirm SMS provider and DLT setup are active.',
      },
      { status, headers: noStore() },
    )
  }

  return NextResponse.json({ sent: true }, { headers: noStore() })
}
