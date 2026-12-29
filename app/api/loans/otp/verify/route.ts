import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { loanOtpVerifySchema } from '@/lib/loan-application-schema'
import {
  checkRateLimit,
  getClientIp,
  loanOtpVerifyLimiter,
  loanOtpVerifyPhoneLimiter,
} from '@/lib/rate-limit'
import { noStore } from '@/lib/cache-control'

/**
 * POST /api/loans/otp/verify
 * Verifies a 6-digit SMS OTP via Supabase Phone Auth (`verifyOtp`) and establishes
 * a verified Supabase Auth session cookie. Never fakes verification.
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const body = await request.json().catch(() => null)
  const parsed = loanOtpVerifySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid OTP payload' },
      { status: 400, headers: noStore() },
    )
  }

  const { phone, token } = parsed.data
  const [ipOnlyRate, ipPhoneRate, phoneOnlyRate] = await Promise.all([
    checkRateLimit(loanOtpVerifyLimiter, `loans:otp:verify:ip:${ip}`),
    checkRateLimit(loanOtpVerifyLimiter, `loans:otp:verify:${ip}:${phone}`),
    checkRateLimit(loanOtpVerifyPhoneLimiter, `loans:otp:verify:phone:${phone}`),
  ])
  if (ipOnlyRate.limited || ipPhoneRate.limited || phoneOnlyRate.limited) {
    const retryAfter =
      Math.max(ipOnlyRate.retryAfter ?? 0, ipPhoneRate.retryAfter ?? 0, phoneOnlyRate.retryAfter ?? 0) ||
      undefined
    return NextResponse.json(
      { error: 'Too many verification attempts. Please request a new OTP later.' },
      {
        status: 429,
        headers: {
          ...noStore(),
          ...(retryAfter ? { 'Retry-After': String(retryAfter) } : {}),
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

  const { data, error } = await supabase.auth.verifyOtp({
    phone: `+91${phone}`,
    token,
    type: 'sms',
  })

  if (error || !data.user) {
    return NextResponse.json(
      { error: 'Invalid or expired OTP. Please check the code and try again.' },
      { status: 401, headers: noStore() },
    )
  }

  return NextResponse.json({ verified: true }, { headers: noStore() })
}
