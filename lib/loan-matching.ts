import {
  emiExact,
  FINANCE_DEFAULTS,
  incomeBasedLoan,
  maxTenureMonths,
  processingFee,
  rateForProfile,
  type BankProduct,
  type FinanceAssumptions,
  type FinanceProfile,
} from '@/lib/finance-engine'
import { ltvForPrice } from '@/lib/cost-of-ownership'

export interface MatchingProfile extends FinanceProfile {
  tenureYears: number
}

export interface MatchedLender {
  product: BankProduct
  ratePct: number
  /** Annual Percentage Rate (%) incorporating upfront processing fee (RBI KFS convention). */
  aprPct: number
  emi: number
  fee: number
  months: number
  matchReasons: string[]
}

export interface UnmatchedLender {
  bankName: string
  reason: string
}

/**
 * Computes Annual Percentage Rate (APR %) incorporating the upfront processing fee.
 *
 * Solves for the monthly internal rate of return `r` where the present value of `months`
 * equal monthly payments (`emi`) equals net disbursed proceeds (`principal - processingFee`):
 *   emi * (1 - (1 + r)^(-months)) / r = principal - processingFee
 * Annualized as nominal APR (`r * 12 * 100`) per RBI Key Fact Statement (KFS) convention.
 *
 * Never returns the nominal interest rate when a positive processing fee is charged.
 */
export function calculateAprPct(
  principal: number,
  ratePct: number,
  processingFeeAmt: number,
  months: number,
): number {
  const n = Math.round(months)
  const cleanRate = Math.round(ratePct * 10000) / 10000
  if (!(principal > 0) || !(n > 0)) return cleanRate

  const fee = Math.max(0, processingFeeAmt)
  if (fee === 0) return cleanRate

  const netProceeds = principal - fee
  if (netProceeds <= 0) return cleanRate

  const emi = emiExact(principal, ratePct, n)
  if (!(emi > 0)) return cleanRate

  // PV(r) is strictly decreasing for r > 0. At r -> 0, PV(0) = emi * n >= principal > netProceeds.
  const pvAt = (r: number): number => {
    if (r <= 0) return emi * n
    return (emi * (1 - Math.pow(1 + r, -n))) / r
  }

  let lo = Math.max(0, ratePct / 12 / 100)
  // Safety check in case floating-point noise puts PV(lo) below netProceeds
  if (pvAt(lo) < netProceeds) lo = 0

  let hi = Math.max(0.05, lo * 2)
  for (let i = 0; i < 40 && pvAt(hi) > netProceeds; i++) {
    hi *= 2
  }

  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2
    if (pvAt(mid) > netProceeds) lo = mid
    else hi = mid
  }

  const annualApr = ((lo + hi) / 2) * 12 * 100
  return Math.round(annualApr * 10000) / 10000
}

export function matchLenders(
  profile: MatchingProfile,
  amount: number,
  propertyPrice: number,
  products: BankProduct[],
  assumptions: FinanceAssumptions = FINANCE_DEFAULTS,
): { matched: MatchedLender[]; unmatched: UnmatchedLender[] } {
  const matched: MatchedLender[] = []
  const unmatched: UnmatchedLender[] = []
  const income = Math.max(0, profile.monthlyIncome) + Math.max(0, profile.coApplicantIncome ?? 0)

  for (const product of products) {
    const skip = (reason: string) => unmatched.push({ bankName: product.bankName, reason })
    const ratePct = rateForProfile(profile, product)
    if (ratePct == null) {
      skip('Not offered for your credit score band')
      continue
    }

    // Assumes minimum income applies to combined income. Confirm with each lender.
    if (product.minIncomeMonthly && income < product.minIncomeMonthly) {
      skip('Income is below the lender minimum')
      continue
    }

    const months = Math.min(
      Math.round(profile.tenureYears * 12),
      maxTenureMonths(profile, assumptions),
      Math.round((product.maxTenureYears ?? assumptions.maxTenureYears) * 12),
    )
    if (months <= 0) {
      skip('Age and tenure limit')
      continue
    }

    const ltv = Math.min(ltvForPrice(propertyPrice), (product.maxLtvPct ?? 100) / 100)
    if (!(amount > 0) || !(propertyPrice > 0) || amount > propertyPrice * ltv) {
      skip('Amount is above the property value limit')
      continue
    }

    if (amount > incomeBasedLoan(profile, ratePct, months, assumptions)) {
      skip('Amount is above what your income supports')
      continue
    }

    const emi = emiExact(amount, ratePct, months)
    const fee = processingFee(amount, product, assumptions)
    const aprPct = calculateAprPct(amount, ratePct, fee, months)

    const matchReasons: string[] = [
      `Credit band (${profile.creditBand}) eligible`,
      `Within ${Math.round(ltv * 100)}% LTV cap`,
      'Within income eligibility limit',
      `Up to ${Math.floor(months / 12)} yr tenure`,
    ]

    matched.push({
      product,
      ratePct,
      aprPct,
      months,
      emi,
      fee,
      matchReasons,
    })
  }

  // Default sort: lowest APR first, then nominal rate, then processing fee.
  matched.sort((a, b) => a.aprPct - b.aprPct || a.ratePct - b.ratePct || a.fee - b.fee)
  return { matched, unmatched }
}
