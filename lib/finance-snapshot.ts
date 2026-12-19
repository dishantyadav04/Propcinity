import type { FinanceProfile, FundingPlan, FundingVerdict } from '@/lib/finance-engine'

/**
 * What may be sent to our servers with a lead, and only after explicit consent.
 * Deliberately coarse: no exact income, savings or EMIs.
 */
export interface FinanceSnapshot {
  verdict: FundingVerdict
  eligibleLoan: number          // rounded to the nearest 1 lakh
  cashNeeded: number            // rounded to the nearest 1 lakh
  emiToIncomeBand: '<=30%' | '30-45%' | '>45%' | 'unknown'
  employment: FinanceProfile['employment']
  creditBand: FinanceProfile['creditBand']
  ratePct: number
  tenureYears: number
  computedAt: string
}

const LAKH = 100_000
const roundTo = (n: number, step: number) => Math.round(n / step) * step

export function buildFinanceSnapshot(plan: FundingPlan, profile: FinanceProfile, now: Date = new Date()): FinanceSnapshot {
  const ratio = plan.emiToIncome
  return {
    verdict: plan.verdict,
    eligibleLoan: roundTo(plan.eligibleLoan, LAKH),
    cashNeeded: roundTo(Math.max(0, plan.cashNeeded), LAKH),
    emiToIncomeBand: ratio == null ? 'unknown' : ratio <= 0.3 ? '<=30%' : ratio <= 0.45 ? '30-45%' : '>45%',
    employment: profile.employment,
    creditBand: profile.creditBand,
    ratePct: plan.ratePct,
    tenureYears: Math.round(plan.tenureMonths / 12),
    computedAt: now.toISOString(),
  }
}
