import { Project, UnitConfig } from '@/types/project'
import { UserIntent, ImportanceRatings } from '@/types/user'
import {
  getEffectiveWeights,
  WeightedMatchBreakdown,
  CriterionScore,
  CriterionKey,
  PersonalizedWeights,
} from '@/lib/weight-calculator'
import { bhkMatchLevel } from '@/lib/matched-units'

export type { WeightedMatchBreakdown, CriterionScore, CriterionKey, PersonalizedWeights }

const CORE_WEIGHTS = { location: 25, propertyType: 10, bhk: 20, budget: 25, timeline: 10 } // sums to 90
const PREFERENCES_BONUS = 10 // additive, on top of the 90

export const TIER_GREAT = 70
export const TIER_GOOD = 50
export const TIER_FAIR = 30
export const MIN_RECOMMENDED_SCORE = TIER_FAIR // floor for even appearing in "Top Picks"

function budgetFitRatio(pMin: number, pMax: number, uMin: number, uMax: number): number {
  if (!pMin && !pMax) return 0.5 // no price data — don't penalize or reward blindly
  if (pMax <= uMin && uMin > 0) return 1 // cheaper than your minimum — fine, that's a bargain
  if (pMin <= uMax) return 1 // ranges overlap — within budget
  const tolerance = (uMax === Infinity ? pMin : uMax) * 0.15
  const overBy = pMin - (uMax === Infinity ? pMin : uMax)
  return Math.max(0, 1 - overBy / (tolerance || 1))
}

function timelineFitRatio(project: Project, timeline?: UserIntent['timeline']): number {
  if (!timeline) return 0.5
  let yearsOut = 2 // fallback estimate
  if (project.constructionStatus === 'ready_to_move') yearsOut = 0
  else if (project.possessionDate) {
    const target = new Date(project.possessionDate).getTime()
    if (!isNaN(target)) yearsOut = Math.max(0, (target - Date.now()) / (365 * 24 * 3600 * 1000))
  } else {
    yearsOut = { pre_launch: 4, new_launch: 2.5, under_construction: 1.5, ready_to_move: 0 }[project.constructionStatus] ?? 2
  }
  const ranges: Record<string, [number, number]> = {
    under_1_year: [0, 1], '1_to_2_years': [1, 2], '3_to_5_years': [3, 5], '5_plus': [5, 99],
  }
  const [lo, hi] = ranges[timeline] ?? [0, 99]
  if (yearsOut <= hi) return 1 // on time or earlier than needed
  return Math.max(0, 1 - (yearsOut - hi) / 2) // taper 0.5/yr late
}

function qualityMultiplier(project: Project): number {
  const rera = project.reraStatus
  let m = rera === 'registered' ? 1
    : rera === 'pending' ? 0.95
    : rera === 'expired' ? 0.75
    : rera === 'not_registered' ? 0.55
    : 0.8 // unknown / not provided — do not penalise as if explicitly unregistered
  if (project.litigation) m *= 0.7
  return m
}

export interface MatchDetails {
  percent: number
  tier: 'great' | 'good' | 'fair' | 'poor'
  excluded: boolean
}

/** @deprecated Use getWeightedMatchDetails / getWeightedMatchPercent. Kept for backward compatibility only. */
export function getMatchDetails(project: Project, intent: any): MatchDetails {
  if (!intent) return { percent: 0, tier: 'poor', excluded: true }
  if ((project.city || '').toLowerCase() !== (intent.city || 'pune').toLowerCase()) {
    return { percent: 0, tier: 'poor', excluded: true }
  }

  const types = (project.unitConfigs || []).map(u => (u.type || '').toLowerCase())
  let weightSum = 0
  let weighted = 0

  if (intent.subLocations?.length > 0) {
    const pLoc = (project.location || '').toLowerCase()
    const match = intent.subLocations.some((sl: string) => pLoc.includes(sl.toLowerCase()) || sl.toLowerCase().includes(pLoc))
    weighted += CORE_WEIGHTS.location * (match ? 1 : 0.3); weightSum += CORE_WEIGHTS.location
  }
  if (intent.propertyType?.length > 0) {
    const match = intent.propertyType.some((sel: string) => {
      const s = sel.toLowerCase()
      if (s === 'apartment') return types.some(t => /^\d/.test(t) || t.includes('bhk') || t.includes('studio') || t.includes('rk'))
      if (s === 'villa') return types.some(t => t.includes('villa') || t.includes('row house'))
      if (s === 'plot') return types.some(t => t.includes('plot'))
      return false
    })
    weighted += CORE_WEIGHTS.propertyType * (match ? 1 : 0.2); weightSum += CORE_WEIGHTS.propertyType
  }
  if (intent.bhkType?.length > 0) {
    const { level } = bhkMatchLevel((project.unitConfigs || []).map(u => u.type || ''), intent.bhkType)
    weighted += CORE_WEIGHTS.bhk * (level === 'exact' ? 1 : level === 'adjacent' ? 0.5 : 0); weightSum += CORE_WEIGHTS.bhk
  }
  if (intent.budget?.min > 0 || intent.budget?.max > 0) {
    const uMin = intent.budget.min || 0
    const uMax = intent.budget.isOpenMax ? Infinity : (intent.budget.max || Infinity)
    const prices = (project.unitConfigs || []).map((u: any) => u.priceMin ?? u.price).filter(Boolean)
    const pMin = prices.length ? Math.min(...prices) : 0
    const pMax = prices.length ? Math.max(...(project.unitConfigs || []).map((u: any) => u.priceMax ?? u.price).filter(Boolean)) : 0
    weighted += CORE_WEIGHTS.budget * budgetFitRatio(pMin, pMax, uMin, uMax); weightSum += CORE_WEIGHTS.budget
  }
  if (intent.timeline) {
    weighted += CORE_WEIGHTS.timeline * timelineFitRatio(project, intent.timeline); weightSum += CORE_WEIGHTS.timeline
  }

  const coreScore = weightSum > 0 ? (weighted / weightSum) * 90 : 60 // fallback if nothing specified yet

  let bonus = 0
  if (intent.preferences?.length > 0) {
    const haystack = [...(project.amenities||[]), ...(project.internalAmenities||[]), ...(project.externalAmenities||[]), ...(project.pros||[])]
      .join(' ').toLowerCase()
    const hits = intent.preferences.filter((p: string) => haystack.includes(p.toLowerCase())).length
    bonus = (hits / intent.preferences.length) * PREFERENCES_BONUS
  }

  const raw = Math.min(100, coreScore + bonus)
  const percent = Math.round(raw * qualityMultiplier(project))
  const tier = percent >= TIER_GREAT ? 'great' : percent >= TIER_GOOD ? 'good' : percent >= TIER_FAIR ? 'fair' : 'poor'
  return { percent, tier, excluded: false }
}

// Legacy-compatible wrappers so existing callers don't need to change shape.
/** @deprecated Use getWeightedMatchPercent. */
export function scoreByIntent(project: Project, intent: any): number {
  return getMatchDetails(project, intent).percent
}
/** @deprecated Use getWeightedMatchPercent. */
export function getMatchPercent(project: Project, intent: any): number {
  return getMatchDetails(project, intent).percent
}

export interface MatchedUnitScore { percent: number; budgetFit: 'under' | 'within' | 'over' }
export function scoreMatchedUnit(project: Project, unit: UnitConfig, intent: UserIntent): MatchedUnitScore {
  const percent = getWeightedMatchDetails(project, intent).totalScore
  const uMin = intent.budget?.min || 0
  const uMax = intent.budget?.isOpenMax ? Infinity : (intent.budget?.max || Infinity)
  const budgetFit: MatchedUnitScore['budgetFit'] = unit.price < uMin ? 'under' : unit.price <= uMax ? 'within' : 'over'
  return { percent, budgetFit }
}

// ─── Weighted Decision Matrix Scoring ─────────────────────────────────────────

function scoreLocation(project: Project, intent: any): { score: number; reason: string } {
  if (!intent.subLocations?.length) return { score: 50, reason: 'No location preference specified' }
  const pLoc = (project.location || '').toLowerCase()
  const exact = intent.subLocations.some((sl: string) => pLoc.includes(sl.toLowerCase()))
  if (exact) return { score: 100, reason: `Located in ${intent.subLocations.find((sl: string) => pLoc.includes(sl.toLowerCase()))}` }
  const partial = intent.subLocations.some((sl: string) => sl.toLowerCase().includes(pLoc) || pLoc.includes(sl.toLowerCase().split(' ')[0]))
  if (partial) return { score: 70, reason: `Near your preferred area` }
  const sameCity = (project.city || '').toLowerCase() === (intent.city || 'pune').toLowerCase()
  return sameCity
    ? { score: 30, reason: `In ${intent.city || 'Pune'} but not your preferred area` }
    : { score: 0, reason: `Different city` }
}

function scoreBudget(project: Project, intent: any): { score: number; reason: string } {
  const uMin = intent.budget?.min || 0
  const uMax = intent.budget?.isOpenMax ? Infinity : (intent.budget?.max || Infinity)
  if (!uMin && !uMax) return { score: 50, reason: 'No budget specified' }
  const prices = (project.unitConfigs || []).map((u: any) => u.price).filter(Boolean)
  if (!prices.length) return { score: 50, reason: 'Price data unavailable' }
  const pMin = Math.min(...prices)
  const pMax = Math.max(...prices)
  if (pMax <= uMin && uMin > 0) return { score: 100, reason: `₹${Math.round(pMin / 100000)}L — well under your budget` }
  if (pMin <= uMax) {
    const fit = pMin >= (uMin || 0) && pMax <= uMax
    return fit
      ? { score: 100, reason: `₹${Math.round(pMin / 100000)}L – ₹${Math.round(pMax / 100000)}L — within budget` }
      : { score: 85, reason: `Starting at ₹${Math.round(pMin / 100000)}L — partially within budget` }
  }
  const overBy = pMin - uMax
  const tolerance = (uMax === Infinity ? pMin : uMax) * 0.2
  const ratio = Math.max(0, 1 - overBy / (tolerance || 1))
  if (ratio > 0.5) return { score: Math.round(60 + ratio * 20), reason: `₹${Math.round(pMin / 100000)}L — slightly above budget` }
  return { score: Math.round(ratio * 50), reason: `₹${Math.round(pMin / 100000)}L — significantly above budget` }
}

function scoreBHK(project: Project, intent: any): { score: number; reason: string } {
  if (!intent.bhkType?.length) return { score: 50, reason: 'No BHK preference specified' }
  const types = (project.unitConfigs || []).map(u => u.type || '')
  const { level, matched } = bhkMatchLevel(types, intent.bhkType)
  if (level === 'exact') return { score: 100, reason: `${matched} available` }
  if (level === 'adjacent') return { score: 50, reason: `Similar BHK options available` }
  return { score: 0, reason: `No matching BHK configuration` }
}

const CONSTRUCTION_LABELS: Record<Project['constructionStatus'], string> = {
  pre_launch: 'Pre-launch',
  new_launch: 'New launch',
  under_construction: 'Under construction',
  ready_to_move: 'Ready to move',
}

/** Shared possession display: month/year when known, else the construction stage. */
export function formatPossession(project: Pick<Project, 'possessionDate' | 'constructionStatus'>): string {
  if (project.possessionDate) {
    const d = new Date(project.possessionDate)
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
    }
  }
  return CONSTRUCTION_LABELS[project.constructionStatus] ?? 'Not provided'
}

function scoreTimeline(project: Project, intent: any): { score: number; reason: string } {
  if (!intent.timeline) return { score: 50, reason: 'No timeline specified' }
  let yearsOut = 2
  if (project.constructionStatus === 'ready_to_move') yearsOut = 0
  else if (project.possessionDate) {
    const target = new Date(project.possessionDate).getTime()
    if (!isNaN(target)) yearsOut = Math.max(0, (target - Date.now()) / (365 * 24 * 3600 * 1000))
  } else {
    yearsOut = { pre_launch: 4, new_launch: 2.5, under_construction: 1.5, ready_to_move: 0 }[project.constructionStatus] ?? 2
  }
  const ranges: Record<string, [number, number]> = {
    under_1_year: [0, 1], '1_to_2_years': [1, 2], '3_to_5_years': [3, 5], '5_plus': [5, 99],
  }
  const labels: Record<string, string> = {
    under_1_year: 'within 1 year', '1_to_2_years': '1–2 years', '3_to_5_years': '3–5 years', '5_plus': '5+ years',
  }
  const [lo, hi] = ranges[intent.timeline] ?? [0, 99]
  if (yearsOut <= hi) {
    const posLabel = formatPossession(project)
    const possessionText = project.possessionDate ? `Possession ${posLabel}` : posLabel
    return { score: 100, reason: `${possessionText} — fits your ${labels[intent.timeline] || intent.timeline} timeline` }
  }
  const late = yearsOut - hi
  if (late <= 1) return { score: 70, reason: `Possession ~${Math.round(yearsOut)} years out — slightly late for your timeline` }
  if (late <= 2) return { score: 40, reason: `Possession ~${Math.round(yearsOut)} years out — late for your timeline` }
  return { score: 15, reason: `Possession ~${Math.round(yearsOut)} years out — significantly late` }
}

function scorePropertyType(project: Project, intent: any): { score: number; reason: string } {
  if (!intent.propertyType?.length) return { score: 50, reason: 'No property type preference' }
  const types = (project.unitConfigs || []).map(u => (u.type || '').toLowerCase())
  const match = intent.propertyType.some((sel: string) => {
    const s = sel.toLowerCase()
    if (s === 'apartment') return types.some(t => /^\d/.test(t) || t.includes('bhk') || t.includes('studio') || t.includes('rk'))
    if (s === 'villa') return types.some(t => t.includes('villa') || t.includes('row house'))
    if (s === 'plot') return types.some(t => t.includes('plot'))
    return false
  })
  if (match) {
    const matched = intent.propertyType.find((sel: string) => {
      const s = sel.toLowerCase()
      if (s === 'apartment') return types.some(t => /^\d/.test(t) || t.includes('bhk') || t.includes('studio'))
      if (s === 'villa') return types.some(t => t.includes('villa') || t.includes('row house'))
      if (s === 'plot') return types.some(t => t.includes('plot'))
      return false
    })
    return { score: 100, reason: `${matched} available` }
  }
  return { score: 20, reason: `No matching property type` }
}

/**
 * Shared preference matcher. Scoring uses substring matching over the combined
 * amenity haystack, so the Compare page must use the same rule or a preference
 * can count toward the score and still render as unmatched.
 */
export function matchesPreference(project: Project, preference: string): boolean {
  const needle = preference.toLowerCase().trim()
  if (!needle) return false
  const haystack = [...(project.amenities || []), ...(project.internalAmenities || []), ...(project.externalAmenities || []), ...(project.pros || [])]
    .join(' ')
    .toLowerCase()
  return haystack.includes(needle)
}

function scorePreferences(project: Project, intent: any): { score: number; reason: string } {
  if (!intent.preferences?.length) return { score: 50, reason: 'No amenity preferences' }
  const hits = intent.preferences.filter((p: string) => matchesPreference(project, p))
  const ratio = hits.length / intent.preferences.length
  if (ratio >= 0.8) return { score: 100, reason: `${hits.length}/${intent.preferences.length} preferences matched` }
  if (ratio >= 0.5) return { score: Math.round(60 + ratio * 40), reason: `${hits.length}/${intent.preferences.length} preferences matched` }
  if (hits.length > 0) return { score: Math.round(ratio * 60), reason: `${hits.length}/${intent.preferences.length} preferences matched` }
  return { score: 10, reason: `Few preferences matched` }
}

const SCORE_FUNCTIONS: Record<CriterionKey, (project: Project, intent: any) => { score: number; reason: string }> = {
  location: scoreLocation,
  budget: scoreBudget,
  bhk: scoreBHK,
  timeline: scoreTimeline,
  propertyType: scorePropertyType,
  preferences: scorePreferences,
}

export function getWeightedMatchDetails(project: Project, intent: any): WeightedMatchBreakdown {
  const { hasRatings, ...weights } = getEffectiveWeights(intent?.importanceRatings)

  if (!intent) {
    return {
      totalScore: 0, weights, hasRatings, qualityMultiplier: 1,
      criteria: {
        location: { score: 0, weight: weights.location, contribution: 0, reason: 'No intent data' },
        budget: { score: 0, weight: weights.budget, contribution: 0, reason: 'No intent data' },
        bhk: { score: 0, weight: weights.bhk, contribution: 0, reason: 'No intent data' },
        timeline: { score: 0, weight: weights.timeline, contribution: 0, reason: 'No intent data' },
        propertyType: { score: 0, weight: weights.propertyType, contribution: 0, reason: 'No intent data' },
        preferences: { score: 0, weight: weights.preferences, contribution: 0, reason: 'No intent data' },
      },
    }
  }

  // Hard filter: city must match
  if ((project.city || '').toLowerCase() !== (intent.city || 'pune').toLowerCase()) {
    return {
      totalScore: 0, weights, hasRatings, qualityMultiplier: 1,
      criteria: {
        location: { score: 0, weight: weights.location, contribution: 0, reason: 'Different city' },
        budget: { score: 0, weight: weights.budget, contribution: 0, reason: 'Different city' },
        bhk: { score: 0, weight: weights.bhk, contribution: 0, reason: 'Different city' },
        timeline: { score: 0, weight: weights.timeline, contribution: 0, reason: 'Different city' },
        propertyType: { score: 0, weight: weights.propertyType, contribution: 0, reason: 'Different city' },
        preferences: { score: 0, weight: weights.preferences, contribution: 0, reason: 'Different city' },
      },
    }
  }

  const criteria = {} as Record<CriterionKey, CriterionScore>
  let totalScore = 0

  for (const key of Object.keys(weights) as CriterionKey[]) {
    const { score, reason } = SCORE_FUNCTIONS[key](project, intent)
    const weight = weights[key]
    const contribution = (weight * score) / 100
    criteria[key] = { score, weight, contribution, reason }
    totalScore += contribution
  }

  // Quality adjustment (RERA + litigation)
  const qm = qualityMultiplier(project)
  totalScore = Math.round(Math.min(100, totalScore * qm))

  // Adjust individual contributions proportionally
  const factor = totalScore > 0 ? totalScore / Object.values(criteria).reduce((s, c) => s + c.contribution, 0) : 0
  for (const key of Object.keys(criteria) as CriterionKey[]) {
    criteria[key].contribution = Math.round(criteria[key].contribution * factor * 10) / 10
  }

  return { totalScore, weights, criteria, hasRatings, qualityMultiplier: qm }
}

export function getWeightedMatchPercent(project: Project, intent: any): number {
  return getWeightedMatchDetails(project, intent).totalScore
}

/** True when a criterion was skipped because the buyer gave no preference for it. */
export function isNoPreferenceReason(reason: string): boolean {
  return /^No .*(specified|preference)/i.test(reason) || reason === 'No intent data'
}

/** The lowest-scoring real mismatch, or null when nothing is below the "good" threshold. */
export function getTopMismatch(breakdown?: WeightedMatchBreakdown | null): string | null {
  if (!breakdown) return null
  const worst = Object.values(breakdown.criteria)
    .filter(c => c.score < TIER_GOOD && !isNoPreferenceReason(c.reason) && c.reason !== 'Different city')
    .sort((a, c) => a.score - c.score)[0]
  return worst?.reason ?? null
}

export function smartRankWeighted(projects: Project[], intent: any): Array<{ id: string; percent: number; breakdown: WeightedMatchBreakdown }> {
  return projects
    .map(p => {
      const breakdown = getWeightedMatchDetails(p, intent)
      return { id: p.id, percent: breakdown.totalScore, breakdown }
    })
    .filter(s => s.percent >= TIER_FAIR)
    .sort((a, b) => b.percent - a.percent)
}
