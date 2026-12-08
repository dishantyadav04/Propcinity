import { z } from 'zod'
import type { Project } from '@/types/project'
import type { UserIntent } from '@/types/user'
import type { BuyerGoal } from '@/lib/decision-profile'
import { computeBenchmark, type PriceBenchmark } from '@/lib/price-benchmark'
import { computeCost } from '@/lib/cost-of-ownership'
import { getWeightedMatchDetails } from '@/lib/match-score'
import { formatINR } from '@/lib/finance-calculations'

/**
 * Seven civic & market indicators ONLY.
 * Strictly NO demographic, caste, religion, community, or commission inputs.
 */
export const LOCALITY_INDICATOR_KEYS = [
  'connectivity',
  'water_civic',
  'social_infra',
  'livability',
  'approvals_clarity',
  'price_momentum',
  'supply_balance',
] as const

export type LocalityIndicatorKey = (typeof LOCALITY_INDICATOR_KEYS)[number]

export const LOCALITY_INDICATOR_LABELS: Record<LocalityIndicatorKey, string> = {
  connectivity: 'Connectivity & Transit',
  water_civic: 'Water & Civic Utilities',
  social_infra: 'Schools & Healthcare',
  livability: 'Noise, Green Cover & Livability',
  approvals_clarity: 'DP & Planning Clarity',
  price_momentum: '3-Year Price Stability',
  supply_balance: 'Supply & Absorption Balance',
}

/**
 * DESIGN PROPOSAL TO VALIDATE WITH BUYERS & ADVISORS (see Open Item #2).
 * Weights sum to 100 per goal and live in one config object for easy iteration.
 */
export const LOCALITY_GOAL_WEIGHTS: Record<BuyerGoal, Record<LocalityIndicatorKey, number>> = {
  live_in: {
    connectivity: 20,
    water_civic: 20,
    social_infra: 18,
    livability: 18,
    approvals_clarity: 10,
    price_momentum: 7,
    supply_balance: 7,
  },
  invest: {
    connectivity: 22,
    water_civic: 12,
    social_infra: 10,
    livability: 8,
    approvals_clarity: 16,
    price_momentum: 18,
    supply_balance: 14,
  },
}

export const RED_RISK_FLAG_SCORE_CAP = 60
export const DEFAULT_STALE_DAYS = 90

export type RiskSeverity = 'green' | 'amber' | 'red'
export type RiskCategory = 'development_plan' | 'zoning' | 'reservation' | 'flood' | 'dispute'

export interface LocalityIndicator {
  key: LocalityIndicatorKey
  score: number
  valueLabel: string
  source: string
  updatedAt: string
  staleAfterDays?: number
}

export interface LocalityRiskFlag {
  category: RiskCategory
  severity: RiskSeverity
  summary: string
  source: string
  updatedAt: string
}

export interface LocalityOutlook {
  lowPct: number
  basePct: number
  highPct: number
  horizonYears: number
  assumptions: string
  source: string
  updatedAt: string
}

export interface LocalityReport {
  localityName: string
  city: string
  goal: BuyerGoal
  rawScore: number
  finalScore: number
  cappedByRedFlag: boolean
  cappedAt: number | null
  staleCount: number
  indicators: Array<LocalityIndicator & { label: string; weight: number; stale: boolean }>
  riskFlags: LocalityRiskFlag[]
  outlook: LocalityOutlook
  commuteHints: string[]
}

export const localityMetricUpsertSchema = z.object({
  locality_id: z.string().uuid(),
  indicator_key: z.enum(LOCALITY_INDICATOR_KEYS),
  score: z.number().int().min(0).max(100),
  value_label: z.string().trim().max(160).default(''),
  source: z.string().trim().min(2, 'Source is mandatory').max(200),
  updated_at: z.string().min(4, 'Last-updated date is mandatory'),
  stale_after_days: z.number().int().min(7).max(365).default(DEFAULT_STALE_DAYS),
})

export function isIndicatorStale(
  updatedAt: string,
  staleAfterDays = DEFAULT_STALE_DAYS,
  now: Date = new Date(),
): boolean {
  const parsed = new Date(updatedAt)
  if (Number.isNaN(parsed.getTime())) return true
  const ageMs = now.getTime() - parsed.getTime()
  return ageMs > staleAfterDays * 24 * 60 * 60 * 1000
}

/**
 * Pure locality scorer:
 * - Combines the 7 civic/market indicators using goal-specific weights.
 * - Any unresolved RED risk flag caps finalScore at 60.
 * - Never accepts demographic, caste, religion, community, or commission inputs.
 */
export function scoreLocality(
  localityName: string,
  city: string,
  indicators: LocalityIndicator[],
  riskFlags: LocalityRiskFlag[],
  outlook: LocalityOutlook,
  goal: BuyerGoal = 'live_in',
  commuteHints: string[] = [],
  now: Date = new Date(),
): LocalityReport {
  const weights = LOCALITY_GOAL_WEIGHTS[goal]
  let weightedSum = 0
  let weightSum = 0
  let staleCount = 0

  const enrichedIndicators = indicators.map((ind) => {
    const w = weights[ind.key] ?? 0
    const clamped = Math.max(0, Math.min(100, Math.round(ind.score)))
    const stale = isIndicatorStale(ind.updatedAt, ind.staleAfterDays ?? DEFAULT_STALE_DAYS, now)
    if (stale) staleCount += 1
    weightedSum += clamped * w
    weightSum += w
    return {
      ...ind,
      score: clamped,
      label: LOCALITY_INDICATOR_LABELS[ind.key],
      weight: w,
      stale,
    }
  })

  const rawScore = weightSum > 0 ? Math.round(weightedSum / weightSum) : 0
  const hasRedFlag = riskFlags.some((flag) => flag.severity === 'red')
  const finalScore = hasRedFlag ? Math.min(rawScore, RED_RISK_FLAG_SCORE_CAP) : rawScore

  return {
    localityName,
    city,
    goal,
    rawScore,
    finalScore,
    cappedByRedFlag: hasRedFlag && rawScore > RED_RISK_FLAG_SCORE_CAP,
    cappedAt: hasRedFlag ? RED_RISK_FLAG_SCORE_CAP : null,
    staleCount,
    indicators: enrichedIndicators,
    riskFlags,
    outlook,
    commuteHints,
  }
}

export interface ProjectConsultingSummary {
  projectId: string
  fitScore: number
  localityScore: number
  localityCapped: boolean
  priceBenchmark: PriceBenchmark | null
  allInCost: number | null
  monthlyEmi: number | null
  whyFits: string[]
  watchOuts: string[]
}

/**
 * Deterministic consulting brief summary for a project.
 * AI may phrase around these numbers, never alter them. Commission is never an input.
 */
export function buildProjectConsultingSummary(
  project: Project,
  allProjects: Project[],
  intent: UserIntent | null,
  localityReport: LocalityReport,
): ProjectConsultingSummary {
  const match = intent ? getWeightedMatchDetails(project, intent) : null
  const benchmark = computeBenchmark(project, allProjects)
  const cheapestUnit = [...(project.unitConfigs ?? [])]
    .filter((u) => u.price > 0)
    .sort((a, b) => a.price - b.price)[0]
  const cost = cheapestUnit
    ? computeCost(project, cheapestUnit, { ratePct: 8.75, tenureYears: 20 })
    : null

  const rawFit = match ? Math.round(match.totalScore * 0.65 + localityReport.finalScore * 0.35) : localityReport.finalScore
  const fitScore = localityReport.cappedAt != null ? Math.min(rawFit, Math.max(65, localityReport.finalScore + 10)) : rawFit

  const whyFits: string[] = []
  const watchOuts: string[] = []

  if (benchmark) {
    if (benchmark.band === 'below') {
      whyFits.push(`${Math.abs(Math.round(benchmark.deltaPct))}% below ${benchmark.scopeLabel} median`)
    } else if (benchmark.band === 'in_line') {
      whyFits.push(`Priced in line with ${benchmark.scopeLabel} median`)
    } else {
      watchOuts.push(`${Math.round(benchmark.deltaPct)}% above ${benchmark.scopeLabel} median`)
    }
  }

  if (project.reraStatus === 'registered') {
    whyFits.push('MahaRERA registered')
  } else {
    watchOuts.push(`RERA status: ${project.reraStatus || 'not verified'}`)
  }

  if (project.constructionStatus === 'ready_to_move') {
    whyFits.push('Ready to move — lower delivery risk')
  } else {
    watchOuts.push('Under construction — check milestone schedule')
  }

  if (project.litigation) {
    watchOuts.unshift('Active litigation noted — advocate review required')
  }

  if (localityReport.cappedAt != null) {
    watchOuts.unshift('Locality carries a red risk flag (score capped at 60)')
  } else if (localityReport.finalScore >= 75) {
    whyFits.push(`Strong locality score (${localityReport.finalScore}/100)`)
  }

  if (cost && intent?.budget?.max && !intent.budget.isOpenMax) {
    if (cost.allIn <= intent.budget.max) {
      whyFits.push(`All-in ${formatINR(cost.allIn)} fits your ceiling`)
    } else {
      watchOuts.push(`All-in ${formatINR(cost.allIn)} exceeds stated ceiling`)
    }
  }

  for (const pro of project.pros ?? []) {
    if (whyFits.length >= 3) break
    if (pro.trim()) whyFits.push(pro.trim())
  }
  for (const con of project.cons ?? []) {
    if (watchOuts.length >= 2) break
    if (con.trim()) watchOuts.push(con.trim())
  }

  return {
    projectId: project.id,
    fitScore: Math.max(0, Math.min(100, fitScore)),
    localityScore: localityReport.finalScore,
    localityCapped: localityReport.cappedAt != null,
    priceBenchmark: benchmark,
    allInCost: cost?.allIn ?? null,
    monthlyEmi: cost?.monthlyEmi ?? null,
    whyFits: whyFits.slice(0, 3),
    watchOuts: watchOuts.slice(0, 2),
  }
}

const DEFAULT_SOURCE = 'PMC DP, IGR & MahaRERA'
const DEFAULT_UPDATED = '2026-11-12T00:00:00Z'

export function getDefaultLocalityReport(
  localityName: string,
  city = 'Pune',
  goal: BuyerGoal = 'live_in',
): LocalityReport {
  const key = localityName.trim().toLowerCase()
  const presets: Record<
    string,
    {
      scores: Record<LocalityIndicatorKey, [number, string]>
      outlook: [number, number, number, string]
      commutes: string[]
      flags: LocalityRiskFlag[]
    }
  > = {
    baner: {
      scores: {
        connectivity: [82, 'Hinjewadi 22 min, Baner Rd 8 min'],
        water_civic: [74, 'PMC pipeline + society STP'],
        social_infra: [85, 'Schools & hospitals within 3 km'],
        livability: [79, 'Established residential pockets'],
        approvals_clarity: [80, 'PMC sanctioned R1 corridor'],
        price_momentum: [76, 'Steady 3-year resale liquidity'],
        supply_balance: [70, 'Moderate upcoming tower pipeline'],
      },
      outlook: [4.2, 6.8, 9.1, 'Base assumes Metro Line 3 operations by 2027 and steady IT absorption; Low reflects Balewadi-Baner link road supply overhang.'],
      commutes: ['Hinjewadi Phase 2: 22 min', 'Baner Road: 8 min'],
      flags: [
        { category: 'development_plan', severity: 'green', summary: '24m DP road widening demarcated in PMC plan', source: DEFAULT_SOURCE, updatedAt: DEFAULT_UPDATED },
        { category: 'zoning', severity: 'green', summary: 'Residential Zone R1', source: DEFAULT_SOURCE, updatedAt: DEFAULT_UPDATED },
        { category: 'flood', severity: 'green', summary: 'Outside Mula river blue/red flood line', source: DEFAULT_SOURCE, updatedAt: DEFAULT_UPDATED },
      ],
    },
    wakad: {
      scores: {
        connectivity: [84, 'Mumbai–Pune Hwy & Hinjewadi 14 min'],
        water_civic: [68, 'PCMC water + seasonal tanker mix'],
        social_infra: [80, 'Strong schools & daily retail'],
        livability: [71, 'High-density IT residential hub'],
        approvals_clarity: [77, 'PCMC sanctioned layouts'],
        price_momentum: [78, 'High salaried tenant demand'],
        supply_balance: [66, 'High active launch density'],
      },
      outlook: [4.0, 6.5, 8.8, 'Base assumes stable Hinjewadi IT occupancy and Wakad junction decongestion; Low factors in high competing supply.'],
      commutes: ['Hinjewadi Phase 1: 14 min', 'Baner: 12 min'],
      flags: [
        { category: 'development_plan', severity: 'amber', summary: 'Peak-hour bottleneck at Wakad flyover approach', source: 'PCMC DP & Traffic Audit', updatedAt: DEFAULT_UPDATED },
        { category: 'zoning', severity: 'green', summary: 'PCMC Residential Zone', source: 'PCMC DP', updatedAt: DEFAULT_UPDATED },
      ],
    },
    kharadi: {
      scores: {
        connectivity: [79, 'EON IT Park 8 min, Airport 20 min'],
        water_civic: [70, 'PMC merger zone utilities expanding'],
        social_infra: [78, 'Hospitals & international schools'],
        livability: [75, 'Modern township clusters'],
        approvals_clarity: [76, 'PMC sanctioned sectors'],
        price_momentum: [81, 'Strong East Pune IT demand'],
        supply_balance: [68, 'Active eastern expansion supply'],
      },
      outlook: [4.5, 7.2, 9.5, 'Base assumes continued EON/WTC commercial expansion; Low accounts for Wagholi-side oversupply.'],
      commutes: ['EON IT Park: 8 min', 'Pune Airport: 20 min'],
      flags: [
        { category: 'flood', severity: 'amber', summary: 'Verify Mula-Mutha riverfront setback for riverside parcels', source: DEFAULT_SOURCE, updatedAt: DEFAULT_UPDATED },
      ],
    },
  }

  const chosen = presets[key] ?? {
    scores: {
      connectivity: [74, 'Arterial road access'],
      water_civic: [70, 'Municipal + borewell mix'],
      social_infra: [75, 'Schools & clinics nearby'],
      livability: [74, 'Mixed residential neighbourhood'],
      approvals_clarity: [75, 'Verify local body sanctions per project'],
      price_momentum: [72, 'Aligned with Pune median'],
      supply_balance: [72, 'Balanced active inventory'],
    },
    outlook: [3.8, 6.0, 8.4, 'Illustrative Pune corridor range based on historical IGR trends and planned transit works; not a guarantee.'],
    commutes: ['Central Pune: 25–35 min'],
    flags: [
      { category: 'development_plan', severity: 'green', summary: 'Check parcel-specific DP remarks during advocate verification', source: DEFAULT_SOURCE, updatedAt: DEFAULT_UPDATED },
    ],
  }

  const indicators: LocalityIndicator[] = LOCALITY_INDICATOR_KEYS.map((k) => ({
    key: k,
    score: chosen.scores[k][0],
    valueLabel: chosen.scores[k][1],
    source: DEFAULT_SOURCE,
    updatedAt: DEFAULT_UPDATED,
    staleAfterDays: DEFAULT_STALE_DAYS,
  }))

  return scoreLocality(
    localityName || 'Pune',
    city,
    indicators,
    chosen.flags,
    {
      lowPct: chosen.outlook[0],
      basePct: chosen.outlook[1],
      highPct: chosen.outlook[2],
      horizonYears: 5,
      assumptions: chosen.outlook[3],
      source: DEFAULT_SOURCE,
      updatedAt: DEFAULT_UPDATED,
    },
    goal,
    chosen.commutes,
  )
}
