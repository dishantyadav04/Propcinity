import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { getActiveBankProductById } from '@/services/loan-products'
import {
  createLoanApplication,
  DuplicateOpenApplicationError,
  listUserLoanApplications,
} from '@/services/loan-applications'
import { matchLenders } from '@/lib/loan-matching'
import { loanApplicationCreateSchema } from '@/lib/loan-application-schema'
import { toIndianMobile } from '@/lib/phone'
import { checkRateLimit, getClientIp, loanApplyLimiter } from '@/lib/rate-limit'
import { noStore } from '@/lib/cache-control'

/**
 * GET /api/loans/applications
 * Authenticated borrower only. Returns ONLY the signed-in user's own applications.
 */
export async function GET() {
  const supabase = await createServerSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Authentication unavailable' }, { status: 503, headers: noStore() })
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json({ error: 'Sign in with your verified mobile to view applications.' }, { status: 401, headers: noStore() })
  }

  try {
    const applications = await listUserLoanApplications(user.id)
    return NextResponse.json({ applications }, { headers: noStore() })
  } catch (err) {
    console.error('[api/loans/applications] list error')
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to load applications' }, { status: 500, headers: noStore() })
  }
}

/**
 * POST /api/loans/applications
 * Verified phone-authenticated user only.
 * Always recomputes the offer on the server from the database product — never trusts
 * rates, EMIs, or fees from the browser. Blocks duplicate open applications (409).
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const supabase = await createServerSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Authentication unavailable' }, { status: 503, headers: noStore() })
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return NextResponse.json(
      { error: 'Please verify your mobile number via OTP before submitting an application.' },
      { status: 401, headers: noStore() },
    )
  }

  const rate = await checkRateLimit(loanApplyLimiter, `loans:apply:${user.id}:${ip}`)
  if (rate.limited) {
    return NextResponse.json(
      { error: 'Too many application submissions. Please try again later.' },
      {
        status: 429,
        headers: {
          ...noStore(),
          ...(rate.retryAfter ? { 'Retry-After': String(rate.retryAfter) } : {}),
        },
      },
    )
  }

  const body = await request.json().catch(() => null)
  const parsed = loanApplicationCreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid application data' },
      { status: 400, headers: noStore() },
    )
  }

  const input = parsed.data

  // Require that the signed-in user verified this exact mobile number via Supabase Phone Auth
  const verifiedPhone = toIndianMobile(user.phone)
  if (!user.phone || !user.phone_confirmed_at || verifiedPhone !== input.phone) {
    return NextResponse.json(
      { error: 'Verify this mobile number via SMS OTP before submitting.' },
      { status: 403, headers: noStore() },
    )
  }

  try {
    const product = await getActiveBankProductById(input.productId)
    if (!product) {
      return NextResponse.json(
        { error: 'Selected lender product is no longer available.' },
        { status: 404, headers: noStore() },
      )
    }

    // Recompute the offer strictly on the server from DB product rates
    const { matched, unmatched } = matchLenders(
      {
        monthlyIncome: input.monthlyIncome,
        coApplicantIncome: input.coApplicantIncome,
        existingEmis: input.existingEmis,
        age: input.age,
        employment: input.employment,
        savings: 0,
        creditBand: input.creditBand,
        tenureYears: input.tenureYears,
      },
      input.amount,
      input.propertyPrice,
      [product],
    )

    if (matched.length === 0) {
      const reason = unmatched[0]?.reason ?? 'Profile does not meet this lender’s criteria.'
      return NextResponse.json({ error: reason }, { status: 422, headers: noStore() })
    }

    const offer = matched[0]
    const nowIso = new Date().toISOString()

    const application = await createLoanApplication({
      userId: user.id,
      productId: product.id,
      name: input.name,
      phone: verifiedPhone,
      amount: input.amount,
      propertyPrice: input.propertyPrice,
      tenureYears: input.tenureYears,
      offerSnapshot: {
        bankName: product.bankName,
        productId: product.id,
        ratePct: offer.ratePct,
        aprPct: offer.aprPct,
        emi: Math.round(offer.emi),
        processingFee: offer.fee,
        tenureMonths: offer.months,
        penalCharges: product.penalCharges ?? null,
        kfsUrl: product.kfsUrl ?? null,
        rateAsOf: product.rateAsOf,
        matchReasons: offer.matchReasons,
        loanPurpose: input.loanPurpose,
        propertyStage: input.propertyStage,
        propertyCity: input.propertyCity,
        computedAt: nowIso,
      },
      consentVersion: input.consentVersion,
      consentAt: nowIso,
    })

    return NextResponse.json({ application }, { status: 201, headers: noStore() })
  } catch (err) {
    if (err instanceof DuplicateOpenApplicationError) {
      return NextResponse.json({ error: err.message }, { status: 409, headers: noStore() })
    }
    console.error('[api/loans/applications] create error')
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to submit application' }, { status: 500, headers: noStore() })
  }
}
