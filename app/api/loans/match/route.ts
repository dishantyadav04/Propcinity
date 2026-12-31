import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { getActiveBankProducts } from '@/services/loan-products'
import { getSiteSettings } from '@/services/site-settings'
import { FINANCE_DEFAULTS } from '@/lib/finance-engine'
import { matchLenders } from '@/lib/loan-matching'
import { loanMatchRequestSchema } from '@/lib/loan-application-schema'
import { classifyBankCategory } from '@/lib/loans-helpers'
import { checkRateLimit, getClientIp, loanMatchLimiter } from '@/lib/rate-limit'
import { noStore } from '@/lib/cache-control'
import { logger } from '@/lib/logger'

/**
 * POST /api/loans/match
 * Public, rate-limited lender matching endpoint.
 * Reads verified products from the database only and returns matched offers
 * sorted by lowest APR by default, plus every unmatched lender with its reason.
 */
export async function POST(request: NextRequest) {
  const { limited, retryAfter } = await checkRateLimit(
    loanMatchLimiter,
    `loans:match:${getClientIp(request)}`,
  )
  if (limited) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a moment and try again.' },
      {
        status: 429,
        headers: {
          ...noStore(),
          ...(retryAfter ? { 'Retry-After': String(retryAfter) } : {}),
        },
      },
    )
  }

  const body = await request.json().catch(() => null)
  const parsed = loanMatchRequestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid loan matching inputs' },
      { status: 400, headers: noStore() },
    )
  }

  const data = parsed.data
  if (data.propertyPrice < data.amount) {
    return NextResponse.json(
      { error: 'Property value must be equal to or greater than the requested loan amount.' },
      { status: 400, headers: noStore() },
    )
  }

  try {
    const [products, settings] = await Promise.all([
      getActiveBankProducts(),
      getSiteSettings().catch(() => null),
    ])
    const assumptions = settings
      ? { ...FINANCE_DEFAULTS, foirByBand: settings.loanRules.foirByBand }
      : FINANCE_DEFAULTS
    const { matched, unmatched } = matchLenders(
      {
        monthlyIncome: data.monthlyIncome,
        coApplicantIncome: data.coApplicantIncome,
        existingEmis: data.existingEmis,
        age: data.age,
        employment: data.employment,
        savings: 0,
        creditBand: data.creditBand,
        tenureYears: data.tenureYears,
      },
      data.amount,
      data.propertyPrice,
      products,
      assumptions,
    )

    return NextResponse.json(
      {
        defaultSort: 'apr_asc',
        borrowerFee: 0,
        matched: matched.map((m) => ({
          productId: m.product.id,
          bankName: m.product.bankName,
          bankLogoUrl: m.product.bankLogoUrl ?? null,
          category: classifyBankCategory(m.product.bankName),
          ratePct: m.ratePct,
          aprPct: m.aprPct,
          emi: Math.round(m.emi),
          processingFee: m.fee,
          tenureMonths: m.months,
          penalCharges: m.product.penalCharges ?? null,
          kfsUrl: m.product.kfsUrl ?? null,
          sourceUrl: m.product.sourceUrl ?? null,
          rateAsOf: m.product.rateAsOf,
          matchReasons: m.matchReasons,
        })),
        unmatched,
      },
      { headers: noStore() },
    )
  } catch (err) {
    logger.error('[api/loans/match] match error')
    Sentry.captureException(err)
    return NextResponse.json(
      { error: 'Unable to match lenders right now. Please try again shortly.' },
      { status: 500, headers: noStore() },
    )
  }
}
