import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { getActiveBankProductById } from '@/services/loan-products'
import { getSiteSettings } from '@/services/site-settings'
import {
  createLoanApplication,
  DuplicateOpenApplicationError,
  listUserLoanApplications,
} from '@/services/loan-applications'
import { FINANCE_DEFAULTS } from '@/lib/finance-engine'
import { matchLenders } from '@/lib/loan-matching'
import { loanApplicationCreateSchema } from '@/lib/loan-application-schema'
import { toIndianMobile } from '@/lib/phone'
import { checkRateLimit, getClientIp, loanApplyLimiter } from '@/lib/rate-limit'
import { noStore } from '@/lib/cache-control'
import { withIdempotency } from '@/lib/idempotency'
import { logger } from '@/lib/logger'

/**
 * GET /api/loans/applications
 * Signed-in users only. Matches strictly by server session `user.id` — never by phone number.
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
    return NextResponse.json(
      { error: 'Sign in to view your loan applications.' },
      { status: 401, headers: noStore() },
    )
  }

  try {
    const applications = await listUserLoanApplications(user.id)
    return NextResponse.json({ applications }, { headers: noStore() })
  } catch (err) {
    logger.error('[api/loans/applications] list error')
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to load applications' }, { status: 500, headers: noStore() })
  }
}

/**
 * POST /api/loans/applications
 * Rate limited (IP + phone), guests allowed.
 * - Sets `user_id` strictly from the server session (null for guests), never from request body.
 * - Validates Indian mobile format, consent, and honeypot.
 * - Recomputes the offer fresh on the server from the DB product (never trusts client rates).
 * - Blocks duplicate open applications (409).
 */
export async function POST(request: NextRequest) {
  const ip = getClientIp(request)
  const ipRate = await checkRateLimit(loanApplyLimiter, `loans:apply:ip:${ip}`)
  if (ipRate.limited) {
    return NextResponse.json(
      { error: 'Too many application submissions. Please try again later.' },
      {
        status: 429,
        headers: {
          ...noStore(),
          ...(ipRate.retryAfter ? { 'Retry-After': String(ipRate.retryAfter) } : {}),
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

  return withIdempotency(request, { scope: 'loans:apply', payload: input }, async () => {
  const phoneRate = await checkRateLimit(loanApplyLimiter, `loans:apply:phone:${input.phone}`)
  if (phoneRate.limited) {
    return NextResponse.json(
      { error: 'Too many application submissions for this phone number. Please try again later.' },
      {
        status: 429,
        headers: {
          ...noStore(),
          ...(phoneRate.retryAfter ? { 'Retry-After': String(phoneRate.retryAfter) } : {}),
        },
      },
    )
  }

  // Derive user_id strictly from server session (never trust client-supplied user_id)
  let userId: string | null = null
  let phoneVerified = false
  const supabase = await createServerSupabaseClient()
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user) {
      userId = user.id
      phoneVerified = Boolean(
        user.phone && user.phone_confirmed_at && toIndianMobile(user.phone) === input.phone,
      )
    }
  }

  try {
    const [product, settings] = await Promise.all([
      getActiveBankProductById(input.productId),
      getSiteSettings().catch(() => null),
    ])

    if (!product) {
      return NextResponse.json(
        { error: 'Selected lender product is no longer available.' },
        { status: 404, headers: noStore() },
      )
    }

    const assumptions = settings
      ? { ...FINANCE_DEFAULTS, foirByBand: settings.loanRules.foirByBand }
      : FINANCE_DEFAULTS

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
      assumptions,
    )

    if (matched.length === 0) {
      const reason = unmatched[0]?.reason ?? 'Profile does not meet this lender’s criteria.'
      return NextResponse.json({ error: reason }, { status: 422, headers: noStore() })
    }

    const offer = matched[0]
    const nowIso = new Date().toISOString()

    const application = await createLoanApplication({
      userId,
      productId: product.id,
      name: input.name,
      phone: input.phone,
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
        phoneVerified,
        computedAt: nowIso,
      },
      consentVersion: input.consentVersion,
      consentAt: nowIso,
    })

    const referenceNumber = `LN-${application.id.slice(0, 8).toUpperCase()}`

    return NextResponse.json(
      {
        application,
        referenceNumber,
        isGuest: userId === null,
      },
      { status: 201, headers: noStore() },
    )
  } catch (err) {
    if (err instanceof DuplicateOpenApplicationError) {
      return NextResponse.json({ error: err.message }, { status: 409, headers: noStore() })
    }
    logger.error('[api/loans/applications] create error')
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to submit application' }, { status: 500, headers: noStore() })
  }
  })
}
