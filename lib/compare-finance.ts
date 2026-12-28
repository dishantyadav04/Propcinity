import type { Project, UnitConfig } from '@/types/project'
import type { UserIntent } from '@/types/user'
import {
  deriveRiskFlags,
  planFunding,
  type FundingPlan,
  type FundingVerdict,
  type RiskLevel,
} from '@/lib/finance-engine'
import { isFinanceReady, type StoredFinance } from '@/lib/finance-profile'
import { getRepresentativeUnit } from '@/lib/matched-units'

export const VERDICT_LABELS: Record<FundingVerdict, string> = {
  ready: 'Fits comfortably',
  tight: 'Tight budget',
  short: 'Short on cash',
  not_eligible: 'Not eligible',
}

export const VERDICT_RANK: Record<FundingVerdict, number> = {
  ready: 3,
  tight: 2,
  short: 1,
  not_eligible: 0,
}

export const RISK_LABELS: Record<RiskLevel, 'Clear' | 'Check' | 'Blocked' | 'Unknown'> = {
  clear: 'Clear',
  caution: 'Check',
  blocked: 'Blocked',
  unknown: 'Unknown',
}

export interface CompareFinanceSummary {
  unit: UnitConfig | null
  plan: FundingPlan | null
  eligibleLoan: number | null
  monthlyEmi: number | null
  cashNeeded: number | null
  verdict: FundingVerdict | null
  verdictLabel: string | null
  verdictRank: number | null
  riskLevel: RiskLevel
  riskLabel: 'Clear' | 'Check' | 'Blocked' | 'Unknown'
}

/** Returns the lowest-priced unit for a project, or null when no priced unit exists. */
export function lowestPricedUnit(project: Project): UnitConfig | null {
  const units = (project.unitConfigs ?? []).filter((u) => Number.isFinite(u.price) && u.price > 0)
  if (units.length === 0) return null
  return units.reduce((lowest, u) => (u.price < lowest.price ? u : lowest), units[0])
}

/**
 * Pure per-project finance summary for the Compare table.
 * Computes funding against the project's lowest-priced unit when the profile is ready,
 * and always derives RERA / legal loan risk flags.
 */
export function financeRowsFor(
  project: Project,
  finance: StoredFinance,
  now: Date = new Date(),
  intent?: UserIntent | null,
): CompareFinanceSummary {
  const risk = deriveRiskFlags(project, now)
  let unit: UnitConfig | null = null
  if (intent?.bhkType?.length) {
    const candidates = intent.bhkType
      .map((bhk) => getRepresentativeUnit(project, bhk))
      .filter((u): u is UnitConfig => Boolean(u && Number.isFinite(u.price) && u.price > 0))
    if (candidates.length > 0) {
      unit = candidates.reduce((best, u) => (u.price < best.price ? u : best), candidates[0])
    }
  }
  if (!unit) unit = lowestPricedUnit(project)

  if (!unit || !isFinanceReady(finance)) {
    return {
      unit,
      plan: null,
      eligibleLoan: null,
      monthlyEmi: null,
      cashNeeded: null,
      verdict: null,
      verdictLabel: null,
      verdictRank: null,
      riskLevel: risk.level,
      riskLabel: RISK_LABELS[risk.level],
    }
  }

  const plan = planFunding(project, unit, finance, {
    ratePct: finance.ratePct,
    tenureYears: finance.tenureYears,
  })

  return {
    unit,
    plan,
    eligibleLoan: plan.eligibleLoan,
    monthlyEmi: plan.emi,
    cashNeeded: Math.max(0, plan.cashNeeded),
    verdict: plan.verdict,
    verdictLabel: VERDICT_LABELS[plan.verdict],
    verdictRank: VERDICT_RANK[plan.verdict],
    riskLevel: risk.level,
    riskLabel: RISK_LABELS[risk.level],
  }
}
