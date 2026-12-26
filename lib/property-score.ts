import type { Project, ReraDossierSummary, UnitConfig } from '@/types/project'
import type { UserIntent } from '@/types/user'
import { sameCity } from '@/lib/cities'
import { CRITERIA_LABELS, CRITERIA_ORDER } from '@/lib/match-labels'
import {
  getWeightedMatchDetails,
  TIER_FAIR,
  TIER_GOOD,
  TIER_GREAT,
  type WeightedMatchBreakdown,
} from '@/lib/match-score'
import { getRepresentativeUnit } from '@/lib/matched-units'
import { lowestPricedUnit } from '@/lib/compare-finance'
import { computeCost } from '@/lib/cost-of-ownership'
import { formatINR } from '@/lib/finance-calculations'
import {
  constructionCarry,
  monthsBetween,
  planFunding,
  type FundingPlan,
} from '@/lib/finance-engine'
import { isFinanceReady, type StoredFinance } from '@/lib/finance-profile'
import { computeBenchmark, type PriceBenchmark } from '@/lib/price-benchmark'

// ─── Public Types ────────────────────────────────────────────────────────────

export type ScoringMode =
  | 'personalized_full'   // Buyer Brief + Personal Finance + MahaRERA
  | 'personalized_brief'  // Buyer Brief + Market Finance + MahaRERA
  | 'finance_only'        // Personal Finance + Market Finance + MahaRERA
  | 'universal'           // Market Finance + MahaRERA (works for guests with zero inputs)

export type PillarKey = 'preferences' | 'financial' | 'maharera'

export type FactorSource = 'brief' | 'finance' | 'market' | 'maharera' | 'project'

export interface SubFactorScore {
  key: string
  label: string
  score: number        // 0-100
  weight: number       // relative share inside pillar (0-100)
  reason: string
  specified: boolean
  source: FactorSource
}

export interface PillarBreakdown {
  key: PillarKey
  label: string
  score: number        // 0-100
  weight: number       // effective weight in final score (0-100)
  active: boolean
  summary: string
  factors: SubFactorScore[]
}

export type SafetyCapCode =
  | 'rera_revoked_or_unregistered'
  | 'active_injunction'
  | 'rera_lapsed_or_abeyance'
  | 'loan_not_eligible'
  | 'major_cash_shortfall'
  | 'severe_delay_risk'
  | 'moderate_cash_shortfall'
  | 'escalated_complaints'

export interface SafetyCap {
  code: SafetyCapCode
  severity: 'critical' | 'warning'
  cap: number
  pillar: 'maharera' | 'financial'
  label: string
  detail: string
}

export interface PropertyScoreContext {
  intent?: UserIntent | null
  finance?: StoredFinance | null
  allProjects?: Project[]
  benchmark?: PriceBenchmark | null
  reraSummary?: ReraDossierSummary | null
  unit?: UnitConfig | null
  now?: Date
}

export interface PropertyScoreBreakdown {
  totalScore: number
  uncappedScore: number
  mode: ScoringMode
  scoreLabel: 'Match' | 'Fit' | 'Score'
  differentCity: boolean
  pillars: Record<PillarKey, PillarBreakdown>
  safetyCaps: SafetyCap[]
  appliedCap: SafetyCap | null
  fundingPlan: FundingPlan | null
  benchmark: PriceBenchmark | null
  dataCoverage: {
    hasBrief: boolean
    hasFinance: boolean
    hasReraDossier: boolean
    hasMarketBenchmark: boolean
  }
  legacyMatch: WeightedMatchBreakdown | null
}

export interface RankedProperty {
  id: string
  percent: number
  breakdown: PropertyScoreBreakdown
  project: Project
}

export { TIER_FAIR, TIER_GOOD, TIER_GREAT }
export const TIER_PRIME = 85

export type ScoreTone = 'success' | 'warning' | 'neutral' | 'danger'

export interface PropertyScoreTier {
  label:
    | 'Prime Pick'
    | 'Smart Pick'
    | 'Solid Option'
    | 'Trade-off'
    | 'Low Priority'
    | 'Review Flag'
    | 'Risk Alert'
  tone: ScoreTone
}

/** Shared tier scale for cards, breakdown headers, and project detail pages. */
export function getPropertyScoreTier(
  score: number,
  hasAppliedCap = false,
): PropertyScoreTier {
  if (hasAppliedCap) {
    return score < TIER_GOOD
      ? { label: 'Risk Alert', tone: 'danger' }
      : { label: 'Review Flag', tone: 'warning' }
  }
  if (score >= TIER_PRIME) return { label: 'Prime Pick', tone: 'success' }
  if (score >= TIER_GREAT) return { label: 'Smart Pick', tone: 'success' }
  if (score >= TIER_GOOD) return { label: 'Solid Option', tone: 'warning' }
  if (score >= TIER_FAIR) return { label: 'Trade-off', tone: 'neutral' }
  return { label: 'Low Priority', tone: 'danger' }
}

// ─── Mode Weights ────────────────────────────────────────────────────────────

const BASE_MODE_WEIGHTS: Record<ScoringMode, Record<PillarKey, number>> = {
  personalized_full:  { preferences: 50, financial: 25, maharera: 25 },
  personalized_brief: { preferences: 60, financial: 15, maharera: 25 },
  finance_only:       { preferences: 0,  financial: 55, maharera: 45 },
  universal:          { preferences: 0,  financial: 45, maharera: 55 },
}

const INVESTMENT_MODE_WEIGHTS: Partial<Record<ScoringMode, Record<PillarKey, number>>> = {
  personalized_full:  { preferences: 45, financial: 30, maharera: 25 },
  personalized_brief: { preferences: 55, financial: 20, maharera: 25 },
}

const MODE_LABELS: Record<ScoringMode, PropertyScoreBreakdown['scoreLabel']> = {
  personalized_full: 'Match',
  personalized_brief: 'Match',
  finance_only: 'Fit',
  universal: 'Score',
}

export const PILLAR_ORDER: PillarKey[] = ['preferences', 'financial', 'maharera']

export const PILLAR_LABELS: Record<PillarKey, string> = {
  preferences: 'Preference fit',
  financial: 'Financial & value',
  maharera: 'MahaRERA & delivery',
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value))
}

function parseDate(s?: string | null): Date | null {
  if (!s) return null
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d
}

function weightedAverage(factors: SubFactorScore[], fallback = 50): number {
  let sum = 0
  let weightSum = 0
  for (const f of factors) {
    if (f.specified && f.weight > 0) {
      sum += f.score * f.weight
      weightSum += f.weight
    }
  }
  if (weightSum <= 0) return fallback
  return Math.round(clamp(sum / weightSum))
}

/** Normalize weights of specified factors so displayed weights inside a pillar sum to 100. */
function normalizeFactorWeights(factors: SubFactorScore[]): SubFactorScore[] {
  const total = factors.reduce((acc, f) => acc + (f.specified ? f.weight : 0), 0)
  if (total <= 0) return factors
  return factors.map((f) => ({
    ...f,
    weight: f.specified ? Math.round((f.weight / total) * 1000) / 10 : 0,
  }))
}

/** Pick the most relevant unit for financial checks: explicit unit > preferred BHK > lowest priced. */
export function selectTargetUnit(
  project: Project,
  intent?: UserIntent | null,
  explicitUnit?: UnitConfig | null,
): UnitConfig | null {
  if (explicitUnit && Number.isFinite(explicitUnit.price) && explicitUnit.price > 0) {
    return explicitUnit
  }
  if (intent?.bhkType?.length) {
    const candidates = intent.bhkType
      .map((bhk) => getRepresentativeUnit(project, bhk))
      .filter((u): u is UnitConfig => Boolean(u && Number.isFinite(u.price) && u.price > 0))
    if (candidates.length > 0) {
      return candidates.reduce((best, u) => (u.price < best.price ? u : best), candidates[0])
    }
  }
  return lowestPricedUnit(project)
}

// ─── Pillar 1: Buyer Preferences ─────────────────────────────────────────────

function evaluatePreferencesPillar(
  project: Project,
  intent: UserIntent | null | undefined,
): {
  active: boolean
  differentCity: boolean
  score: number
  summary: string
  factors: SubFactorScore[]
  legacyMatch: WeightedMatchBreakdown | null
} {
  if (!intent) {
    return {
      active: false,
      differentCity: false,
      score: 0,
      summary: 'Set your 60-second buyer brief to score personal preferences.',
      factors: [],
      legacyMatch: null,
    }
  }

  const legacy = getWeightedMatchDetails(project, intent)
  const differentCity = Boolean(
    intent.city && !sameCity(project.city, intent.city),
  )

  const factors: SubFactorScore[] = CRITERIA_ORDER.map((key) => {
    const c = legacy.criteria[key]
    return {
      key,
      label: CRITERIA_LABELS[key],
      score: c.score,
      weight: c.weight,
      reason: c.reason,
      specified: c.specified,
      source: 'brief',
    }
  })

  if (differentCity) {
    return {
      active: true,
      differentCity: true,
      score: 0,
      summary: 'Outside your preferred city.',
      factors,
      legacyMatch: legacy,
    }
  }

  const hasSpecified = !legacy.noPreferences && factors.some((f) => f.specified)
  if (!hasSpecified) {
    return {
      active: false,
      differentCity: false,
      score: 0,
      summary: 'No brief preferences specified yet.',
      factors,
      legacyMatch: legacy,
    }
  }

  // Pure preference fit without the legacy qualityMultiplier (RERA/legal lives in Pillar 3).
  const normalized = normalizeFactorWeights(factors)
  const score = weightedAverage(normalized, 50)
  const strongCount = normalized.filter((f) => f.specified && f.score >= TIER_GREAT).length
  const totalSpecified = normalized.filter((f) => f.specified).length

  const summary =
    score >= 80
      ? `Strong match on ${strongCount}/${totalSpecified} brief criteria`
      : score >= 60
        ? `Fits ${strongCount}/${totalSpecified} brief criteria well`
        : `Mixed fit across your ${totalSpecified} brief criteria`

  return {
    active: true,
    differentCity: false,
    score,
    summary,
    factors: normalized,
    legacyMatch: legacy,
  }
}

// ─── Pillar 2: Financial Readiness & Market Value ────────────────────────────

function scoreMarketBenchmark(benchmark: PriceBenchmark | null): SubFactorScore {
  if (!benchmark) {
    return {
      key: 'marketValue',
      label: 'Market price value',
      score: 65,
      weight: 0,
      reason: 'Too few peer projects to benchmark price per sq ft',
      specified: false,
      source: 'market',
    }
  }

  const d = benchmark.deltaPct
  let score: number
  if (d <= -12) score = 98
  else if (d <= 0) score = Math.round(80 + ((-d) / 12) * 18)
  else if (d <= 10) score = Math.round(80 - (d / 10) * 16)
  else if (d <= 25) score = Math.round(64 - ((d - 10) / 15) * 28)
  else score = Math.max(15, Math.round(36 - (d - 25) * 0.8))

  const absDelta = Math.abs(d).toFixed(1).replace(/\.0$/, '')
  const scopeText = `${benchmark.scopeLabel} median (₹${benchmark.medianPpsf.toLocaleString('en-IN')}/sqft)`
  const reason =
    d <= -5
      ? `${absDelta}% below ${scopeText}`
      : d >= 5
        ? `${absDelta}% above ${scopeText}`
        : `In line with ${scopeText}`

  return {
    key: 'marketValue',
    label: 'Market price value',
    score: clamp(score),
    weight: 45,
    reason,
    specified: true,
    source: 'market',
  }
}

function scoreBankFinancing(
  project: Project,
  summary: ReraDossierSummary | null,
): SubFactorScore {
  const approvalCount = (project.bankApprovals ?? []).length
  const hasPlans = (project.paymentPlans ?? []).length > 0
  const reraStatusLower = (summary?.status ?? project.reraStatus ?? '').toLowerCase()
  const isBlockedRera =
    reraStatusLower.includes('revok') ||
    reraStatusLower.includes('de-register') ||
    reraStatusLower.includes('laps') ||
    reraStatusLower === 'expired' ||
    reraStatusLower === 'not_registered'

  // If neither bank approvals nor payment plans have been added (and RERA isn't blocked),
  // omit this factor rather than showing a placeholder score or penalising missing admin data.
  if (approvalCount === 0 && !hasPlans && !isBlockedRera) {
    return {
      key: 'bankFinancing',
      label: 'Bank approvals & liquidity',
      score: 0,
      weight: 0,
      reason: 'Bank approvals not added',
      specified: false,
      source: 'market',
    }
  }

  let score: number
  let reason: string

  if (isBlockedRera) {
    score = 15
    reason = 'RERA standing makes mainstream bank funding unlikely'
  } else if (approvalCount >= 4) {
    score = 94
    reason = `Approved by ${approvalCount} banks${hasPlans ? ' with flexible payment plans' : ''}`
  } else if (approvalCount >= 2) {
    score = 82
    reason = `Approved by ${approvalCount} banks${hasPlans ? ' with payment plan options' : ''}`
  } else if (approvalCount === 1) {
    score = 70
    reason = `Approved by ${project.bankApprovals![0].bankName}${hasPlans ? ' + payment plans' : ''}`
  } else {
    score = 75
    reason = 'Flexible payment plans available'
  }

  if (hasPlans && approvalCount > 0 && !isBlockedRera) {
    score = Math.min(100, score + 5)
  }

  return {
    key: 'bankFinancing',
    label: 'Bank approvals & liquidity',
    score: clamp(score),
    weight: 30,
    reason,
    specified: true,
    source: 'market',
  }
}

function scoreAllInEfficiency(
  project: Project,
  unit: UnitConfig | null,
  ratePct: number,
  tenureYears: number,
): SubFactorScore {
  if (!unit) {
    return {
      key: 'allInEfficiency',
      label: 'All-in cost efficiency',
      score: 60,
      weight: 0,
      reason: 'Unit pricing unavailable to estimate all-in taxes & fees',
      specified: false,
      source: 'market',
    }
  }

  const cost = computeCost(project, unit, { ratePct, tenureYears })
  const overheadPct = cost.price > 0 ? ((cost.allIn - cost.price) / cost.price) * 100 : 0
  const overheadLabel = `${overheadPct.toFixed(1)}%`

  let score: number
  let reason: string
  if (cost.gstPct === 0) {
    score = overheadPct <= 10 ? 96 : 88
    reason = `Zero GST (ready with OC) — ${overheadLabel} statutory & upkeep overhead`
  } else if (cost.gstPct <= 1) {
    score = 86
    reason = `1% affordable GST — ${overheadLabel} total statutory & upkeep overhead`
  } else if (overheadPct <= 14.5) {
    score = 76
    reason = `5% GST + stamp duty — ${overheadLabel} all-in overhead (${formatINR(cost.allIn)} all-in)`
  } else if (overheadPct <= 17) {
    score = 65
    reason = `${overheadLabel} all-in overhead including taxes, parking & maintenance`
  } else {
    score = 52
    reason = `Higher ${overheadLabel} all-in overhead above base price`
  }

  return {
    key: 'allInEfficiency',
    label: 'All-in cost efficiency',
    score: clamp(score),
    weight: 25,
    reason,
    specified: true,
    source: 'market',
  }
}

function evaluateFinancialPillar(
  project: Project,
  unit: UnitConfig | null,
  finance: StoredFinance | null | undefined,
  benchmark: PriceBenchmark | null,
  summary: ReraDossierSummary | null,
  purpose: UserIntent['purpose'] | undefined,
  now: Date,
): {
  active: boolean
  score: number
  summary: string
  factors: SubFactorScore[]
  fundingPlan: FundingPlan | null
  hasPersonalFinance: boolean
  caps: SafetyCap[]
} {
  const hasPersonal = Boolean(finance && isFinanceReady(finance) && unit)
  const ratePct = finance?.ratePct ?? 8.5
  const tenureYears = finance?.tenureYears ?? 20
  const caps: SafetyCap[] = []

  const marketFactor = scoreMarketBenchmark(benchmark)
  const bankFactor = scoreBankFinancing(project, summary)
  const efficiencyFactor = scoreAllInEfficiency(project, unit, ratePct, tenureYears)

  if (!hasPersonal || !finance || !unit) {
    if (purpose === 'investment' && marketFactor.specified) {
      marketFactor.weight = 55
      if (bankFactor.specified) bankFactor.weight = 25
      if (efficiencyFactor.specified) efficiencyFactor.weight = 20
    }
    const factors = normalizeFactorWeights([marketFactor, bankFactor, efficiencyFactor])
    const hasAnyFactor = factors.some((f) => f.specified)
    const score = weightedAverage(factors, 55)
    const summaryText = !hasAnyFactor
      ? 'Pricing & financial data not added yet'
      : benchmark
        ? benchmark.band === 'below'
          ? `Priced below ${benchmark.scopeLabel} median; add finance profile for personal EMI fit`
          : benchmark.band === 'above'
            ? `Priced above ${benchmark.scopeLabel} median; add finance profile for personal EMI fit`
            : `Fair market pricing; add finance profile for personal affordability`
        : 'Based on statutory cost structure; add finance profile for personal EMI fit'

    return {
      active: hasAnyFactor,
      score,
      summary: summaryText,
      factors,
      fundingPlan: null,
      hasPersonalFinance: false,
      caps,
    }
  }

  const plan = planFunding(project, unit, finance, { ratePct, tenureYears })
  const hasSavings = finance.savings > 0

  // 1. Cash & Loan Funding Readiness
  let fundingScore: number
  let fundingReason: string
  let fundingSpecified = true
  if (plan.verdict === 'not_eligible') {
    fundingScore = 10
    fundingReason = 'Current income, age, or credit band does not qualify for the required loan'
    caps.push({
      code: 'loan_not_eligible',
      severity: 'critical',
      cap: 45,
      pillar: 'financial',
      label: 'Loan not eligible',
      detail: 'Your finance profile does not currently qualify for a home loan on this configuration.',
    })
  } else if (!hasSavings && plan.verdict === 'short') {
    // Savings not entered yet (default 0) — omit upfront cash shortfall check so
    // buyers who only entered income/age are not falsely capped at 55% on every project.
    fundingSpecified = false
    fundingScore = 70
    fundingReason = 'Add savings in your finance profile to check upfront cash readiness'
  } else if (plan.verdict === 'ready') {
    const bufferPct = plan.cost.allIn > 0 ? plan.surplus / plan.cost.allIn : 0
    fundingScore = bufferPct >= 0.1 ? 100 : 92
    fundingReason = `Funded comfortably — ${formatINR(plan.surplus)} savings buffer after all-in cash needed`
  } else if (plan.verdict === 'tight') {
    fundingScore = 72
    fundingReason = `Fundable on ${unit.type}, but cash buffer or EMI ratio is tight`
  } else {
    const shortfall = Math.abs(plan.surplus)
    const shortfallRatio = plan.cashNeeded > 0 ? shortfall / plan.cashNeeded : 1
    fundingScore = Math.max(15, Math.round(56 - shortfallRatio * 75))
    fundingReason = `Short by ${formatINR(shortfall)} for down payment, stamp duty & taxes`

    if (shortfallRatio > 0.25) {
      caps.push({
        code: 'major_cash_shortfall',
        severity: 'warning',
        cap: 55,
        pillar: 'financial',
        label: 'Major cash shortfall',
        detail: `Current savings are short by ${formatINR(shortfall)} (${Math.round(shortfallRatio * 100)}% of upfront cash needed).`,
      })
    } else {
      caps.push({
        code: 'moderate_cash_shortfall',
        severity: 'warning',
        cap: 65,
        pillar: 'financial',
        label: 'Cash shortfall',
        detail: `Current savings are short by ${formatINR(shortfall)} for down payment & statutory taxes.`,
      })
    }
  }

  // 2. EMI Comfort (FOIR)
  let emiScore: number
  let emiReason: string
  if (plan.eligibleLoan <= 0 || plan.emiToIncome === null) {
    emiScore = 15
    emiReason = 'EMI comfort unavailable without loan eligibility'
  } else {
    const ratio = plan.emiToIncome
    const pct = Math.round(ratio * 100)
    if (ratio <= 0.25) {
      emiScore = 100
      emiReason = `Total EMIs at ${pct}% of household income — very comfortable`
    } else if (ratio <= 0.30) {
      emiScore = 92
      emiReason = `Total EMIs at ${pct}% of household income — comfortable`
    } else if (ratio <= 0.38) {
      emiScore = 78
      emiReason = `Total EMIs at ${pct}% of household income — manageable`
    } else if (ratio <= 0.45) {
      emiScore = 58
      emiReason = `Total EMIs at ${pct}% of household income — stretch`
    } else if (ratio <= 0.55) {
      emiScore = 34
      emiReason = `Total EMIs at ${pct}% of household income — heavy burden`
    } else {
      emiScore = 15
      emiReason = `Total EMIs at ${pct}% of household income — exceeds safe lending limits`
    }
  }

  // 3. Construction Carry Exposure (Pre-EMI + waiting rent)
  let carryFactor: SubFactorScore
  if (project.constructionStatus === 'ready_to_move') {
    carryFactor = {
      key: 'carryExposure',
      label: 'Pre-possession carry',
      score: 95,
      weight: 10,
      reason: 'Ready to move — zero pre-EMI or overlapping rent carry',
      specified: true,
      source: 'finance',
    }
  } else {
    const carry = constructionCarry(project, plan.eligibleLoan, ratePct, finance, now)
    if (carry && unit.price > 0) {
      const carryPct = (carry.totalCarry / unit.price) * 100
      const carryScore =
        carryPct <= 4 ? 88 : carryPct <= 10 ? 74 : carryPct <= 18 ? 54 : 32
      carryFactor = {
        key: 'carryExposure',
        label: 'Pre-possession carry',
        score: carryScore,
        weight: 10,
        reason: `Est. ${formatINR(carry.totalCarry)} pre-EMI${carry.totalRent > 0 ? ' + rent' : ''} over ~${carry.monthsToPossession} mo`,
        specified: true,
        source: 'finance',
      }
    } else {
      carryFactor = {
        key: 'carryExposure',
        label: 'Pre-possession carry',
        score: 70,
        weight: 0,
        reason: 'Possession timeline unavailable to estimate pre-EMI carry',
        specified: false,
        source: 'finance',
      }
    }
  }

  const fundingFactor: SubFactorScore = {
    key: 'fundingReadiness',
    label: 'Cash & loan readiness',
    score: clamp(fundingScore),
    weight: fundingSpecified ? (purpose === 'investment' ? 30 : 35) : 0,
    reason: fundingReason,
    specified: fundingSpecified,
    source: 'finance',
  }

  const emiFactor: SubFactorScore = {
    key: 'emiComfort',
    label: 'Monthly EMI comfort',
    score: clamp(emiScore),
    weight: purpose === 'investment' ? 22 : 25,
    reason: emiReason,
    specified: true,
    source: 'finance',
  }

  marketFactor.weight = marketFactor.specified ? (purpose === 'investment' ? 23 : 15) : 0
  bankFactor.weight = bankFactor.specified ? 8 : 0
  efficiencyFactor.weight = efficiencyFactor.specified ? 7 : 0

  const factors = normalizeFactorWeights([
    fundingFactor,
    emiFactor,
    carryFactor,
    marketFactor,
    bankFactor,
    efficiencyFactor,
  ])
  const score = weightedAverage(factors, 50)

  const summaryText =
    plan.verdict === 'not_eligible'
      ? 'Not eligible for required loan under current profile'
      : !hasSavings && plan.verdict === 'short'
        ? `Loan-eligible (${formatINR(plan.emi)}/mo EMI); add savings to check upfront cash`
        : plan.verdict === 'ready'
          ? `Fits your finances comfortably (${formatINR(plan.emi)}/mo EMI)`
          : plan.verdict === 'tight'
            ? `Fundable, with a tight monthly or cash buffer (${formatINR(plan.emi)}/mo EMI)`
            : `Short by ${formatINR(Math.abs(plan.surplus))} on upfront cash needed`

  return {
    active: true,
    score,
    summary: summaryText,
    factors,
    fundingPlan: plan,
    hasPersonalFinance: true,
    caps,
  }
}

// ─── Pillar 3: MahaRERA Compliance & Delivery Health ─────────────────────────

function evaluateMahaReraPillar(
  project: Project,
  summary: ReraDossierSummary | null,
  now: Date,
): {
  active: boolean
  score: number
  summary: string
  factors: SubFactorScore[]
  caps: SafetyCap[]
  hasDossier: boolean
} {
  const hasDossier = Boolean(summary)
  const caps: SafetyCap[] = []
  const source: FactorSource = hasDossier ? 'maharera' : 'project'

  const hasExplicitNegativeRera =
    project.reraStatus === 'not_registered' ||
    project.reraStatus === 'expired' ||
    project.reraStatus === 'pending'
  const hasExplicitLitigation = project.litigation === true

  // When no MahaRERA dossier has been added for this project and there are no explicit
  // RERA/litigation red flags on the project record, omit the MahaRERA pillar cleanly
  // rather than rendering placeholder scores or penalising un-captured projects.
  if (!hasDossier && !hasExplicitNegativeRera && !hasExplicitLitigation) {
    return {
      active: false,
      score: 0,
      summary: 'MahaRERA dossier not added for this project yet.',
      factors: [],
      caps: [],
      hasDossier: false,
    }
  }

  // ── 1. Registration & Statutory Standing ─────────────────────────────────
  const rawStatus = (summary?.status ?? project.reraStatus ?? '').toLowerCase().trim()
  const standingSpecified = hasDossier || hasExplicitNegativeRera
  let standingScore = 0
  let standingReason = 'RERA registration status not verified yet'

  if (standingSpecified) {
    if (rawStatus === 'completed') {
      standingScore = 100
      standingReason = 'MahaRERA status: Completed'
    } else if (rawStatus === 'active' || rawStatus === 'registered') {
      standingScore = hasDossier ? 92 : 86
      standingReason = hasDossier
        ? `MahaRERA Active (${summary!.reraId})`
        : project.reraId
          ? `RERA registered (${project.reraId})`
          : 'RERA registered'
    } else if (rawStatus === 'pending') {
      standingScore = 55
      standingReason = 'RERA registration is pending'
    } else if (!rawStatus) {
      standingScore = 52
      standingReason = 'RERA registration status not verified yet'
    } else if (rawStatus.includes('abeyance')) {
      standingScore = 15
      standingReason = 'MahaRERA status: Under Abeyance'
      caps.push({
        code: 'rera_lapsed_or_abeyance',
        severity: 'critical',
        cap: 45,
        pillar: 'maharera',
        label: 'MahaRERA under abeyance',
        detail: 'Project registration is placed under abeyance on MahaRERA.',
      })
    } else if (rawStatus.includes('laps') || rawStatus === 'expired') {
      standingScore = 18
      standingReason = hasDossier ? 'MahaRERA registration has Lapsed' : 'RERA registration has expired'
      caps.push({
        code: 'rera_lapsed_or_abeyance',
        severity: 'critical',
        cap: 45,
        pillar: 'maharera',
        label: 'RERA registration lapsed',
        detail: 'Registration has expired/lapsed on MahaRERA; verify renewal before booking.',
      })
    } else {
      // Revoked / De-Registered / not_registered
      standingScore = 5
      standingReason =
        rawStatus === 'not_registered'
          ? 'Not registered with RERA'
          : `MahaRERA status: ${summary?.status ?? project.reraStatus}`
      caps.push({
        code: 'rera_revoked_or_unregistered',
        severity: 'critical',
        cap: 35,
        pillar: 'maharera',
        label: rawStatus === 'not_registered' ? 'Unregistered with RERA' : 'MahaRERA revoked/de-registered',
        detail: 'Projects without valid RERA registration carry severe legal and bank-funding risk.',
      })
    }
  }

  // Statutory certificate & expiry adjustments
  const effectivePossession =
    parseDate(summary?.revisedCompletionDate) ??
    parseDate(project.reraPossessionDate) ??
    parseDate(project.possessionDate)
  const reraExpiry = parseDate(project.reraExpiry)

  if (standingSpecified && standingScore >= 50) {
    if (reraExpiry && effectivePossession && reraExpiry < effectivePossession) {
      standingScore -= 12
      standingReason += '; RERA expiry precedes possession'
    }
    if (project.constructionStatus === 'ready_to_move') {
      if (project.occupancyCertificate === true) {
        standingScore = Math.min(100, standingScore + 6)
        standingReason += ' · OC confirmed'
      } else if (project.occupancyCertificate === false) {
        standingScore -= 12
        standingReason += ' · OC not confirmed'
      }
    } else if (project.commencementCertificate === false) {
      standingScore -= 8
      standingReason += ' · CC not confirmed'
    }
  }

  const standingFactor: SubFactorScore = {
    key: 'reraStanding',
    label: 'RERA standing & approvals',
    score: clamp(standingScore),
    weight: standingSpecified ? 28 : 0,
    reason: standingReason,
    specified: standingSpecified,
    source,
  }

  // ── 2. Schedule & Construction Velocity (only when MahaRERA dossier has schedule/progress data)
  const reraPossDate = parseDate(project.reraPossessionDate)
  const builderPossDate = parseDate(project.possessionDate)
  const builderSlipMonths =
    reraPossDate && builderPossDate ? Math.max(0, monthsBetween(reraPossDate, builderPossDate)) : 0
  const extensionMonths = Math.max(summary?.extensionMonths ?? 0, builderSlipMonths)
  // Treat project.constructionPercent === 0 as unset fallback; honor explicit MahaRERA constructionPct.
  const constructionPct =
    summary?.constructionPct != null
      ? summary.constructionPct
      : typeof project.constructionPercent === 'number' && project.constructionPercent > 0
        ? project.constructionPercent
        : null

  const hasDeliveryData =
    hasDossier &&
    Boolean(
      summary?.originalCompletionDate ||
        summary?.revisedCompletionDate ||
        constructionPct != null ||
        project.constructionStatus === 'ready_to_move',
    )

  let deliveryScore = 0
  let deliveryReason = 'Schedule data not available'

  if (hasDeliveryData) {
    if (extensionMonths === 0) {
      deliveryScore = summary?.originalCompletionDate ? 94 : 84
      deliveryReason = summary?.originalCompletionDate
        ? 'On original MahaRERA schedule (no extensions)'
        : 'No RERA deadline extensions recorded'
    } else if (extensionMonths <= 6) {
      deliveryScore = 76
      deliveryReason = `Completion date extended by ${extensionMonths} mo`
    } else if (extensionMonths <= 12) {
      deliveryScore = 60
      deliveryReason = `Completion date extended by ${extensionMonths} mo`
    } else if (extensionMonths <= 24) {
      deliveryScore = 42
      deliveryReason = `Extended by ${extensionMonths} mo on MahaRERA`
    } else {
      deliveryScore = 22
      deliveryReason = `Extended by ${extensionMonths} mo on MahaRERA`
      caps.push({
        code: 'severe_delay_risk',
        severity: 'warning',
        cap: 62,
        pillar: 'maharera',
        label: 'Major timeline extension',
        detail: `MahaRERA completion date has been pushed back by ${extensionMonths} months.`,
      })
    }

    if (project.constructionStatus === 'ready_to_move' || (constructionPct != null && constructionPct >= 95)) {
      deliveryScore = extensionMonths > 12 ? Math.max(deliveryScore, 74) : Math.max(deliveryScore, 95)
      deliveryReason =
        project.constructionStatus === 'ready_to_move'
          ? 'Ready to move — construction delivery risk eliminated'
          : `${Math.round(constructionPct!)}% construction reported complete`
    } else if (constructionPct != null && effectivePossession) {
      const monthsLeft = monthsBetween(now, effectivePossession)
      if (monthsLeft >= 0 && monthsLeft <= 12 && constructionPct < 60) {
        deliveryScore -= 32
        deliveryReason = `${Math.round(constructionPct)}% built with ${monthsLeft} mo left — high delay risk`
        if (!caps.some((c) => c.code === 'severe_delay_risk')) {
          caps.push({
            code: 'severe_delay_risk',
            severity: 'warning',
            cap: 62,
            pillar: 'maharera',
            label: 'High delivery delay risk',
            detail: `Only ${Math.round(constructionPct)}% constructed with ${monthsLeft} month(s) remaining to possession.`,
          })
        }
      } else if (monthsLeft >= 0 && monthsLeft <= 18 && constructionPct < 40) {
        deliveryScore -= 24
        deliveryReason = `${Math.round(constructionPct)}% built with ${monthsLeft} mo left — behind pace`
      } else {
        const regDate = parseDate(summary?.registrationDate)
        if (regDate && effectivePossession > regDate) {
          const totalDuration = monthsBetween(regDate, effectivePossession)
          const elapsed = monthsBetween(regDate, now)
          if (totalDuration >= 12 && elapsed > 0) {
            const expectedPct = clamp((elapsed / totalDuration) * 100)
            const lag = expectedPct - constructionPct
            if (lag <= 10) {
              deliveryScore = Math.min(100, deliveryScore + 4)
              deliveryReason += ` · ${Math.round(constructionPct)}% built (on pace)`
            } else if (lag <= 25) {
              deliveryScore -= 10
              deliveryReason += ` · ${Math.round(constructionPct)}% built (slightly behind pace)`
            } else {
              deliveryScore -= 20
              deliveryReason += ` · ${Math.round(constructionPct)}% built (lagging expected pace)`
            }
          } else {
            deliveryReason += ` · ${Math.round(constructionPct)}% built`
          }
        } else {
          deliveryReason += ` · ${Math.round(constructionPct)}% built`
        }
      }
    }
  }

  const deliveryFactor: SubFactorScore = {
    key: 'deliveryHealth',
    label: 'Schedule & construction pace',
    score: clamp(deliveryScore),
    weight: hasDeliveryData ? 26 : 0,
    reason: deliveryReason,
    specified: hasDeliveryData,
    source,
  }

  // ── 3. Legal & Buyer Complaint Record ────────────────────────────────────
  const litigationsCount = Math.max(summary?.litigationsCount ?? 0, project.litigation ? 1 : 0)
  const hasInjunction = summary?.hasInjunction ?? false
  const complaintsCount = summary?.complaintsCount ?? 0
  const escalatedCount = summary?.escalatedComplaintsCount ?? 0
  const criticalEvents = summary?.criticalChangelogCount ?? 0

  const hasLegalData =
    (hasDossier && summary?.fieldCompleteness === 'full') ||
    litigationsCount > 0 ||
    complaintsCount > 0

  let legalScore = 0
  const legalNotes: string[] = []

  if (hasLegalData) {
    legalScore = hasDossier && summary?.fieldCompleteness === 'full' ? 98 : 86

    if (hasInjunction) {
      legalScore = 12
      legalNotes.push('Court injunction recorded on MahaRERA')
      caps.push({
        code: 'active_injunction',
        severity: 'critical',
        cap: 42,
        pillar: 'maharera',
        label: 'Court injunction active',
        detail: 'MahaRERA litigation records indicate an injunction has been passed on this project.',
      })
    } else {
      if (litigationsCount > 0) {
        const litPenalty = Math.min(44, 24 + (litigationsCount - 1) * 8)
        legalScore -= litPenalty
        legalNotes.push(`${litigationsCount} court litigation${litigationsCount === 1 ? '' : 's'}`)
      }

      if (complaintsCount > 0) {
        const totalUnits = summary?.totalUnits ?? null
        const effectiveCount =
          totalUnits && totalUnits >= 100
            ? (complaintsCount / totalUnits) * 100
            : complaintsCount
        legalScore -= Math.min(24, Math.round(effectiveCount * 6))
        legalNotes.push(`${complaintsCount} MahaRERA complaint${complaintsCount === 1 ? '' : 's'}`)
      }

      if (escalatedCount > 0) {
        legalScore -= Math.min(36, escalatedCount * 14)
        legalNotes.push(`${escalatedCount} escalated/non-compliance order${escalatedCount === 1 ? '' : 's'}`)
        if (escalatedCount >= 2) {
          caps.push({
            code: 'escalated_complaints',
            severity: 'warning',
            cap: 65,
            pillar: 'maharera',
            label: 'Escalated RERA complaints',
            detail: `${escalatedCount} non-compliance or execution complaints recorded on MahaRERA.`,
          })
        }
      }

      if (criticalEvents > 0) {
        legalScore -= Math.min(16, criticalEvents * 8)
        legalNotes.push(`${criticalEvents} critical filing change${criticalEvents === 1 ? '' : 's'}`)
      }
    }
  }

  const legalReason =
    legalNotes.length > 0
      ? legalNotes.join(' · ')
      : 'Zero litigations and zero complaints on MahaRERA'

  const legalFactor: SubFactorScore = {
    key: 'legalRecord',
    label: 'Legal & complaint record',
    score: clamp(legalScore),
    weight: hasLegalData ? 26 : 0,
    reason: legalReason,
    specified: hasLegalData,
    source,
  }

  // ── 4. Market Absorption, RERA Financial Discipline & Builder Track Record ─
  const trustSignals: number[] = []
  const trustParts: string[] = []

  if (summary?.salesPct != null) {
    const sp = summary.salesPct
    let salesScore: number
    if (sp >= 45 && sp <= 90) salesScore = 92
    else if (sp > 90) salesScore = 88
    else if (sp >= 25) salesScore = 78
    else salesScore = project.constructionStatus === 'pre_launch' || project.constructionStatus === 'new_launch' ? 74 : 56

    trustSignals.push(salesScore)
    trustParts.push(`${Math.round(sp)}% units sold (${summary.soldUnits}/${summary.totalUnits})`)
  }

  if (summary?.costIncurredRatio != null && summary?.financialWorkDonePct != null) {
    const incurredPct = summary.costIncurredRatio * 100
    const gap = incurredPct - summary.financialWorkDonePct
    const disciplineScore = gap <= 10 ? 92 : gap <= 20 ? 74 : gap <= 30 ? 54 : 34
    trustSignals.push(disciplineScore)
    trustParts.push(
      gap <= 10
        ? `Cost spend aligned with ${Math.round(summary.financialWorkDonePct)}% work done`
        : `Cost incurred (${Math.round(incurredPct)}%) ahead of physical work (${Math.round(summary.financialWorkDonePct)}%)`,
    )
  }

  if (summary && (summary.statutoryDocCategories > 0 || summary.encumbranceCount > 0)) {
    let docScore =
      summary.statutoryDocCategories >= 4 ? 90 : summary.statutoryDocCategories >= 2 ? 78 : 64
    if (summary.encumbranceCount >= 3) docScore -= 12
    else if (summary.encumbranceCount >= 1) docScore -= 5
    trustSignals.push(clamp(docScore))
    if (summary.statutoryDocCategories >= 3) {
      trustParts.push(`${summary.statutoryDocCategories} statutory doc categories filed`)
    }
    if (summary.encumbranceCount > 0) {
      trustParts.push(`${summary.encumbranceCount} lender encumbrance${summary.encumbranceCount === 1 ? '' : 's'}`)
    }
  }

  if (
    hasDossier &&
    (project.builderScore != null ||
      project.builderCompletedProjects != null ||
      project.builderYearsExperience != null)
  ) {
    let bScore = 70
    if (typeof project.builderScore === 'number' && Number.isFinite(project.builderScore) && project.builderScore > 0) {
      bScore = project.builderScore <= 10 ? project.builderScore * 10 : project.builderScore
    } else {
      const projScore =
        (project.builderCompletedProjects ?? 0) >= 10
          ? 88
          : (project.builderCompletedProjects ?? 0) >= 5
            ? 78
            : (project.builderCompletedProjects ?? 0) >= 2
              ? 68
              : 58
      const yrsScore =
        (project.builderYearsExperience ?? 0) >= 15
          ? 88
          : (project.builderYearsExperience ?? 0) >= 8
            ? 78
            : (project.builderYearsExperience ?? 0) >= 3
              ? 68
              : 58
      bScore = Math.round((projScore + yrsScore) / 2)
    }
    trustSignals.push(clamp(bScore))
    if (project.builderCompletedProjects) {
      trustParts.push(`${project.builderCompletedProjects} completed builder projects`)
    } else if (project.builderYearsExperience) {
      trustParts.push(`${project.builderYearsExperience}+ yrs builder experience`)
    }
  }

  const hasExecutionData = trustSignals.length > 0
  const executionScore = hasExecutionData
    ? Math.round(trustSignals.reduce((a, b) => a + b, 0) / trustSignals.length)
    : 0

  const executionFactor: SubFactorScore = {
    key: 'executionTrust',
    label: 'Sales velocity & execution',
    score: clamp(executionScore),
    weight: hasExecutionData ? 20 : 0,
    reason: trustParts.slice(0, 2).join(' · '),
    specified: hasExecutionData,
    source: summary?.salesPct != null || summary?.costIncurredRatio != null ? 'maharera' : 'project',
  }

  const factors = normalizeFactorWeights([
    standingFactor,
    deliveryFactor,
    legalFactor,
    executionFactor,
  ])
  const score = weightedAverage(factors, 60)

  const summaryText =
    caps.some((c) => c.severity === 'critical')
      ? caps.find((c) => c.severity === 'critical')!.label
      : score >= 82
        ? 'Strong MahaRERA compliance, schedule & legal record'
        : score >= 62
          ? 'Acceptable compliance with minor watchpoints'
          : 'Material compliance or delivery risks flagged'

  return { active: true, score, summary: summaryText, factors, caps, hasDossier }
}

// ─── Unified Adaptive Scorer ─────────────────────────────────────────────────

/**
 * Computes Propcinity's Adaptive 3-Pillar Property Score (0–100%) for ANY user:
 * - Guest (no brief, no finance): Universal Score (MahaRERA Health + Market Value)
 * - Brief only: Personalized Match (Brief + Market Value + MahaRERA Health)
 * - Finance only: Financial Fit (Personal Finance + Market Value + MahaRERA Health)
 * - Brief + Finance: Full 3-Pillar Match (Brief + Personal Finance + MahaRERA Health)
 *
 * Pillars or sub-factors without data (e.g. un-added bank approvals or un-synced MahaRERA)
 * are omitted rather than scored with placeholders, and weights renormalize over active pillars.
 * Severe MahaRERA or financial red flags enforce transparent safety caps.
 */
export function scoreProperty(
  project: Project,
  ctx: PropertyScoreContext = {},
): PropertyScoreBreakdown {
  const now = ctx.now ?? new Date()
  const summary = ctx.reraSummary !== undefined ? ctx.reraSummary : (project.reraSummary ?? null)
  const benchmark =
    ctx.benchmark !== undefined
      ? ctx.benchmark
      : ctx.allProjects
        ? computeBenchmark(project, ctx.allProjects)
        : null
  const targetUnit = selectTargetUnit(project, ctx.intent, ctx.unit)

  const pref = evaluatePreferencesPillar(project, ctx.intent)
  const fin = evaluateFinancialPillar(
    project,
    targetUnit,
    ctx.finance,
    benchmark,
    summary,
    ctx.intent?.purpose,
    now,
  )
  const rera = evaluateMahaReraPillar(project, summary, now)

  const hasBrief = pref.active
  const hasFinance = fin.hasPersonalFinance

  const mode: ScoringMode =
    hasBrief && hasFinance
      ? 'personalized_full'
      : hasBrief
        ? 'personalized_brief'
        : hasFinance
          ? 'finance_only'
          : 'universal'

  const baseWeights =
    (ctx.intent?.purpose === 'investment' && INVESTMENT_MODE_WEIGHTS[mode]) ||
    BASE_MODE_WEIGHTS[mode]

  // Renormalize weights strictly across pillars that actually have data for this project.
  const rawActive: Record<PillarKey, number> = {
    preferences: pref.active ? baseWeights.preferences : 0,
    financial: fin.active ? baseWeights.financial : 0,
    maharera: rera.active ? baseWeights.maharera : 0,
  }
  const activeWeightSum = rawActive.preferences + rawActive.financial + rawActive.maharera

  const effectiveWeights: Record<PillarKey, number> =
    activeWeightSum > 0
      ? {
          preferences: Math.round((rawActive.preferences / activeWeightSum) * 100),
          financial: Math.round((rawActive.financial / activeWeightSum) * 100),
          maharera: Math.round((rawActive.maharera / activeWeightSum) * 100),
        }
      : { preferences: 0, financial: 0, maharera: 0 }

  // Fix rounding drift so displayed active weights always sum to 100.
  if (activeWeightSum > 0) {
    const roundedSum =
      effectiveWeights.preferences + effectiveWeights.financial + effectiveWeights.maharera
    const diff = 100 - roundedSum
    if (diff !== 0) {
      const largestKey = (['preferences', 'financial', 'maharera'] as PillarKey[]).reduce(
        (best, k) => (rawActive[k] > rawActive[best] ? k : best),
        'preferences',
      )
      effectiveWeights[largestKey] += diff
    }
  }

  const pillars: Record<PillarKey, PillarBreakdown> = {
    preferences: {
      key: 'preferences',
      label: PILLAR_LABELS.preferences,
      score: pref.score,
      weight: effectiveWeights.preferences,
      active: pref.active,
      summary: pref.summary,
      factors: pref.factors,
    },
    financial: {
      key: 'financial',
      label: PILLAR_LABELS.financial,
      score: fin.score,
      weight: effectiveWeights.financial,
      active: fin.active,
      summary: fin.summary,
      factors: fin.factors,
    },
    maharera: {
      key: 'maharera',
      label: PILLAR_LABELS.maharera,
      score: rera.score,
      weight: effectiveWeights.maharera,
      active: rera.active,
      summary: rera.summary,
      factors: rera.factors,
    },
  }

  const safetyCaps = [...rera.caps, ...fin.caps].sort((a, b) => a.cap - b.cap)

  // Hard city filter when buyer specified a city that does not match this project
  if (pref.differentCity) {
    return {
      totalScore: 0,
      uncappedScore: 0,
      mode,
      scoreLabel: MODE_LABELS[mode],
      differentCity: true,
      pillars,
      safetyCaps,
      appliedCap: null,
      fundingPlan: fin.fundingPlan,
      benchmark,
      dataCoverage: {
        hasBrief,
        hasFinance,
        hasReraDossier: rera.hasDossier,
        hasMarketBenchmark: Boolean(benchmark),
      },
      legacyMatch: pref.legacyMatch,
    }
  }

  const uncappedScore =
    activeWeightSum > 0
      ? Math.round(
          clamp(
            (pillars.preferences.score * rawActive.preferences +
              pillars.financial.score * rawActive.financial +
              pillars.maharera.score * rawActive.maharera) /
              activeWeightSum,
          ),
        )
      : 50

  const strictestCap = safetyCaps[0] ?? null
  const totalScore = strictestCap ? Math.min(uncappedScore, strictestCap.cap) : uncappedScore
  const appliedCap = strictestCap && totalScore < uncappedScore ? strictestCap : null

  return {
    totalScore,
    uncappedScore,
    mode,
    scoreLabel: MODE_LABELS[mode],
    differentCity: false,
    pillars,
    safetyCaps,
    appliedCap,
    fundingPlan: fin.fundingPlan,
    benchmark,
    dataCoverage: {
      hasBrief,
      hasFinance,
      hasReraDossier: rera.hasDossier,
      hasMarketBenchmark: Boolean(benchmark),
    },
    legacyMatch: pref.legacyMatch,
  }
}

/**
 * Ranks all properties using the Adaptive 3-Pillar Property Score.
 * Works for guests (no brief/finance) as well as personalized users.
 */
export function rankProperties(
  projects: Project[],
  ctx: Omit<PropertyScoreContext, 'allProjects' | 'benchmark' | 'unit'> & {
    minScore?: number
    precomputed?: Map<string, PropertyScoreBreakdown>
  } = {},
): RankedProperty[] {
  const { minScore = 0, precomputed, ...scoreCtx } = ctx
  const ranked: RankedProperty[] = projects.map((project) => {
    const breakdown =
      precomputed?.get(project.id) ??
      scoreProperty(project, { ...scoreCtx, allProjects: projects })
    return {
      id: project.id,
      percent: breakdown.totalScore,
      breakdown,
      project,
    }
  })

  return ranked
    .filter((item) => !item.breakdown.differentCity && item.percent >= minScore)
    .sort((a, b) => {
      if (b.percent !== a.percent) return b.percent - a.percent
      if (b.breakdown.pillars.maharera.score !== a.breakdown.pillars.maharera.score) {
        return b.breakdown.pillars.maharera.score - a.breakdown.pillars.maharera.score
      }
      if (b.breakdown.pillars.financial.score !== a.breakdown.pillars.financial.score) {
        return b.breakdown.pillars.financial.score - a.breakdown.pillars.financial.score
      }
      const aPos = new Date(a.project.possessionDate || '2099-12-31').getTime()
      const bPos = new Date(b.project.possessionDate || '2099-12-31').getTime()
      if (aPos !== bPos) return aPos - bPos
      const aPrice = lowestPricedUnit(a.project)?.price ?? Infinity
      const bPrice = lowestPricedUnit(b.project)?.price ?? Infinity
      return aPrice - bPrice
    })
}

/** Compute a score map + breakdown map for an entire project catalog in one pass. */
export function scoreProjectCatalog(
  projects: Project[],
  ctx: Omit<PropertyScoreContext, 'allProjects' | 'benchmark' | 'unit'> = {},
): {
  scoreMap: Map<string, number>
  breakdownMap: Map<string, PropertyScoreBreakdown>
} {
  const scoreMap = new Map<string, number>()
  const breakdownMap = new Map<string, PropertyScoreBreakdown>()
  for (const project of projects) {
    const breakdown = scoreProperty(project, { ...ctx, allProjects: projects })
    scoreMap.set(project.id, breakdown.totalScore)
    breakdownMap.set(project.id, breakdown)
  }
  return { scoreMap, breakdownMap }
}

/** Score a specific unit configuration inside a project (used on Compare & unit cards). */
export function scorePropertyUnit(
  project: Project,
  unit: UnitConfig,
  ctx: Omit<PropertyScoreContext, 'unit'> = {},
): {
  percent: number
  budgetFit: 'under' | 'within' | 'over'
  breakdown: PropertyScoreBreakdown
} {
  const breakdown = scoreProperty(
    { ...project, unitConfigs: [unit] },
    { ...ctx, unit },
  )
  const uMin = ctx.intent?.budget?.min || 0
  const uMax = ctx.intent?.budget?.isOpenMax ? Infinity : (ctx.intent?.budget?.max || Infinity)
  const budgetFit: 'under' | 'within' | 'over' =
    unit.price < uMin ? 'under' : unit.price <= uMax ? 'within' : 'over'
  return { percent: breakdown.totalScore, budgetFit, breakdown }
}
