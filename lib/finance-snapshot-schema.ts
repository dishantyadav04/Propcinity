import { z } from 'zod'
import {
  incomeBasedLoan,
  maxAffordablePrice,
  maxTenureMonths,
  type FundingPlan,
  type FundingVerdict,
} from '@/lib/finance-engine'
import { calculateEMI } from '@/lib/finance-calculations'
import { ltvForPrice } from '@/lib/cost-of-ownership'
import type { StoredFinance } from '@/lib/finance-profile'
import type { FinanceSnapshot } from '@/lib/finance-snapshot'

/**
 * Strict Zod schema for the optional coarse finance snapshot sent with leads.
 * `.strict()` guarantees no exact income, savings, or EMI values can ride along.
 */
export const financeSnapshotSchema = z
  .object({
    verdict: z.enum(['ready', 'tight', 'short', 'not_eligible']),
    eligibleLoan: z.number().int().nonnegative(),
    cashNeeded: z.number().int().nonnegative(),
    emiToIncomeBand: z.enum(['<=30%', '30-45%', '>45%', 'unknown']),
    employment: z.enum(['salaried', 'self_employed']),
    creditBand: z.enum(['excellent', 'good', 'fair', 'poor', 'unknown']),
    ratePct: z.number().min(3).max(25),
    tenureYears: z.number().int().min(0).max(40),
    computedAt: z.string().datetime(),
  })
  .strict()

const LAKH = 100_000
const roundToLakh = (n: number) => Math.round(Math.max(0, n) / LAKH) * LAKH

/**
 * Suggests default lead qualification dropdown values from a FundingPlan.
 * Users can always edit these before submitting.
 */
export function suggestLeadFinanceFields(plan: Pick<FundingPlan, 'verdict' | 'eligibleLoan' | 'surplus'>): {
  financeType: 'self_funded' | 'loan_not_applied' | 'unsure'
  budgetReady: 'yes_full' | 'yes_partial' | 'no_still_planning'
} {
  const financeType =
    plan.eligibleLoan > 0
      ? 'loan_not_applied'
      : plan.surplus >= 0
        ? 'self_funded'
        : 'unsure'

  const budgetReady =
    plan.verdict === 'ready'
      ? 'yes_full'
      : plan.verdict === 'tight'
        ? 'yes_partial'
        : 'no_still_planning'

  return { financeType, budgetReady }
}

/**
 * Builds a coarse, project-agnostic FinanceSnapshot for general callback forms
 * (e.g. /loans pages) where no specific project is selected.
 * Never includes exact income, savings, or existing EMIs.
 */
export function buildGeneralFinanceSnapshot(
  finance: StoredFinance,
  now: Date = new Date(),
): FinanceSnapshot {
  const months = Math.min(Math.round(finance.tenureYears * 12), maxTenureMonths(finance))
  const incomeLoan = months > 0 ? incomeBasedLoan(finance, finance.ratePct, months) : 0
  const maxPrice = maxAffordablePrice(finance, {
    ratePct: finance.ratePct,
    tenureYears: finance.tenureYears,
  })
  const ltvLoan = maxPrice > 0 ? Math.round(maxPrice * ltvForPrice(maxPrice)) : 0
  const eligibleLoan = maxPrice > 0 ? Math.min(incomeLoan, ltvLoan) : incomeLoan
  const emi = months > 0 && eligibleLoan > 0 ? calculateEMI(eligibleLoan, finance.ratePct, months) : 0
  const income = Math.max(0, finance.monthlyIncome) + Math.max(0, finance.coApplicantIncome ?? 0)
  const ratio = income > 0 ? (emi + Math.max(0, finance.existingEmis)) / income : null

  const verdict: FundingVerdict =
    eligibleLoan <= 0
      ? 'not_eligible'
      : maxPrice <= 0
        ? 'short'
        : (ratio ?? 0) > 0.3
          ? 'tight'
          : 'ready'

  return {
    verdict,
    eligibleLoan: roundToLakh(eligibleLoan),
    cashNeeded: roundToLakh(Math.max(0, maxPrice - eligibleLoan)),
    emiToIncomeBand:
      ratio == null ? 'unknown' : ratio <= 0.3 ? '<=30%' : ratio <= 0.45 ? '30-45%' : '>45%',
    employment: finance.employment,
    creditBand: finance.creditBand,
    ratePct: finance.ratePct,
    tenureYears: Math.round(months / 12),
    computedAt: now.toISOString(),
  }
}
