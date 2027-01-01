import { Project, UnitConfig } from '@/types/project'
import { UserIntent } from '@/types/user'
import {
  getEffectiveWeights,
  WeightedMatchBreakdown,
  CriterionScore,
  CriterionKey,
  PersonalizedWeights,
} from '@/lib/weight-calculator'
import { bhkMatchLevel } from '@/lib/matched-units'
import { displayCity, sameCity } from '@/lib/cities'

export type { WeightedMatchBreakdown, CriterionScore, CriterionKey, PersonalizedWeights }

export const TIER_GREAT = 70
export const TIER_GOOD = 50
export const TIER_FAIR = 30
export const MIN_RECOMMENDED_SCORE = TIER_FAIR // floor for even appearing in "Top Picks"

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

export interface MatchedUnitScore { percent: number; budgetFit: 'under' | 'within' | 'over' }
export function scoreMatchedUnit(project: Project, unit: UnitConfig, intent: UserIntent): MatchedUnitScore {
  // Score this unit alone so budget/BHK factors are unit-specific
  const percent = getWeightedMatchDetails({ ...project, unitConfigs: [unit] }, intent).totalScore
  const uMin = intent.budget?.min || 0
  const uMax = intent.budget?.isOpenMax ? Infinity : (intent.budget?.max || Infinity)
  const budgetFit: MatchedUnitScore['budgetFit'] = unit.price < uMin ? 'under' : unit.price <= uMax ? 'within' : 'over'
  return { percent, budgetFit }
}

// ─── Weighted Decision Matrix Scoring ─────────────────────────────────────────

type FactorResult = { score: number; reason: string; specified: boolean }
type MatchIntent = Partial<UserIntent>

function scoreLocation(project: Project, intent: MatchIntent): FactorResult {
  if (!intent.subLocations?.length) return { score: 50, reason: 'No location preference specified', specified: false }
  const pLoc = (project.location || '').toLowerCase().trim()
  const wants: string[] = intent.subLocations.map((s: string) => s.toLowerCase().trim()).filter(Boolean)

  if (pLoc) {
    const hit = wants.find((sl) => pLoc.includes(sl) || sl.includes(pLoc))
    if (hit) {
      const original = intent.subLocations.find((s: string) => s.toLowerCase().trim() === hit)
      return { score: 100, reason: `Located in ${original ?? hit}`, specified: true }
    }
    // partial: share a meaningful word (>=4 chars), not just the first token
    const pWords = new Set(pLoc.split(/[\s,\-/]+/).filter((w) => w.length >= 4))
    const partial = wants.some((sl) => sl.split(/[\s,\-/]+/).some((w) => w.length >= 4 && pWords.has(w)))
    if (partial) return { score: 70, reason: 'Near your preferred area', specified: true }
  }
  return sameCity(project.city, intent.city)
    ? { score: 30, reason: `In ${displayCity(intent.city)} but not your preferred area`, specified: true }
    : { score: 0, reason: 'Different city', specified: true }
}

function scoreBudget(project: Project, intent: MatchIntent): FactorResult {
  const hasBudget = (intent.budget?.min || 0) > 0 || (intent.budget?.max || 0) > 0 || !!intent.budget?.isOpenMax
  const uMin = intent.budget?.min || 0
  const uMax = intent.budget?.isOpenMax ? Infinity : (intent.budget?.max || Infinity)
  if (!hasBudget) return { score: 50, reason: 'No budget specified', specified: false }
  const prices = (project.unitConfigs || []).map((u) => u.price).filter(Boolean)
  if (!prices.length) return { score: 50, reason: 'Price data unavailable', specified: true }
  const pMin = Math.min(...prices)
  const pMax = Math.max(...prices)
  if (pMax <= uMin && uMin > 0) return { score: 100, reason: `₹${Math.round(pMin / 100000)}L — well under your budget`, specified: true }
  if (pMin <= uMax) {
    const fit = pMin >= (uMin || 0) && pMax <= uMax
    return fit
      ? { score: 100, reason: `₹${Math.round(pMin / 100000)}L – ₹${Math.round(pMax / 100000)}L — within budget`, specified: true }
      : { score: 85, reason: `Starting at ₹${Math.round(pMin / 100000)}L — partially within budget`, specified: true }
  }
  const overBy = pMin - uMax
  const tolerance = (uMax === Infinity ? pMin : uMax) * 0.2
  const ratio = Math.max(0, 1 - overBy / (tolerance || 1))
  if (ratio > 0.5) return { score: Math.round(60 + ratio * 20), reason: `₹${Math.round(pMin / 100000)}L — slightly above budget`, specified: true }
  return { score: Math.round(ratio * 50), reason: `₹${Math.round(pMin / 100000)}L — significantly above budget`, specified: true }
}

/** Typical carpet areas used to turn the buyer's budget into a ₹/sqft target. */
const BHK_AREA_SQFT: Record<number, number> = { 1: 600, 2: 1000, 3: 1400, 4: 2000, 5: 2600 }

function expectedAreaForBhk(bhkTypes: string[]): number | null {
  const areas = bhkTypes
    .map((type) => {
      if (/studio/i.test(type)) return 400
      const match = type.match(/(\d+(?:\.\d+)?)/)
      if (!match) return null
      const rooms = Math.round(parseFloat(match[1]))
      return BHK_AREA_SQFT[rooms] ?? (rooms > 5 ? 2600 : null)
    })
    .filter((area): area is number => area !== null)
    .sort((a, b) => a - b)

  if (!areas.length) return null
  return areas[Math.floor(areas.length / 2)]
}

function formatRate(rate: number): string {
  return `₹${Math.round(rate).toLocaleString('en-IN')}/sqft`
}

/**
 * Value-per-sqft: compares the project's best unit rate against the rate implied
 * by the buyer's budget and expected area for their preferred BHK. This is a
 * different signal from absolute budget — a unit can fit the budget but buy less
 * area than the buyer should expect at that spend.
 */
function scorePricePerSqft(project: Project, intent: MatchIntent): FactorResult {
  const max = intent.budget?.isOpenMax ? Infinity : (intent.budget?.max || 0)
  if (!max || !Number.isFinite(max)) return { score: 50, reason: 'No budget specified', specified: false }

  const expectedArea = expectedAreaForBhk(intent.bhkType || [])
  if (!expectedArea) return { score: 50, reason: 'No BHK preference specified', specified: false }

  const target = max / expectedArea
  const rates = (project.unitConfigs || [])
    .map((u: UnitConfig) => {
      const price = Number(u.price) || 0
      const area = Number(u.area) || 0
      const rate = area > 0 ? price / area : Number(u.pricePerSqFt) || 0
      return rate > 0 ? rate : null
    })
    .filter((rate: number | null): rate is number => rate !== null)

  if (!rates.length) return { score: 50, reason: 'Price per sqft unavailable', specified: true }

  const best = Math.min(...rates)
  const ratio = best / target
  if (ratio <= 1) return { score: 100, reason: `${formatRate(best)} — within your ${formatRate(target)} value target`, specified: true }
  if (ratio <= 1.15) return { score: 80, reason: `${formatRate(best)} — slightly above your ${formatRate(target)} value target`, specified: true }
  if (ratio <= 1.3) return { score: 55, reason: `${formatRate(best)} — above your ${formatRate(target)} value target`, specified: true }
  return {
    score: Math.max(0, Math.round(55 - (ratio - 1.3) * 100)),
    reason: `${formatRate(best)} — well above your ${formatRate(target)} value target`,
    specified: true,
  }
}

function scoreBHK(project: Project, intent: MatchIntent): FactorResult {
  if (!intent.bhkType?.length) return { score: 50, reason: 'No BHK preference specified', specified: false }
  const types = (project.unitConfigs || []).map(u => u.type || '')
  const { level, matched } = bhkMatchLevel(types, intent.bhkType)
  if (level === 'exact') return { score: 100, reason: `${matched} available`, specified: true }
  if (level === 'adjacent') return { score: 50, reason: 'Similar BHK options available', specified: true }
  return { score: 0, reason: 'No matching BHK configuration', specified: true }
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

function scoreTimeline(project: Project, intent: MatchIntent): FactorResult {
  if (!intent.timeline) return { score: 50, reason: 'No timeline specified', specified: false }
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
    return { score: 100, reason: `${possessionText} — fits your ${labels[intent.timeline] || intent.timeline} timeline`, specified: true }
  }
  const late = yearsOut - hi
  if (late <= 1) return { score: 70, reason: `Possession ~${Math.round(yearsOut)} years out — slightly late for your timeline`, specified: true }
  if (late <= 2) return { score: 40, reason: `Possession ~${Math.round(yearsOut)} years out — late for your timeline`, specified: true }
  return { score: 15, reason: `Possession ~${Math.round(yearsOut)} years out — significantly late`, specified: true }
}

function scorePropertyType(project: Project, intent: MatchIntent): FactorResult {
  if (!intent.propertyType?.length) return { score: 50, reason: 'No property type preference', specified: false }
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
    return { score: 100, reason: `${matched} available`, specified: true }
  }
  return { score: 20, reason: 'No matching property type', specified: true }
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

function scorePreferences(project: Project, intent: MatchIntent): FactorResult {
  if (!intent.preferences?.length) return { score: 50, reason: 'No amenity preferences', specified: false }
  const hits = intent.preferences.filter((p: string) => matchesPreference(project, p))
  const ratio = hits.length / intent.preferences.length
  if (ratio >= 0.8) return { score: 100, reason: `${hits.length}/${intent.preferences.length} preferences matched`, specified: true }
  if (ratio >= 0.5) return { score: Math.round(60 + ratio * 40), reason: `${hits.length}/${intent.preferences.length} preferences matched`, specified: true }
  if (hits.length > 0) return { score: Math.round(ratio * 60), reason: `${hits.length}/${intent.preferences.length} preferences matched`, specified: true }
  return { score: 10, reason: 'Few preferences matched', specified: true }
}

const SCORE_FUNCTIONS: Record<CriterionKey, (project: Project, intent: MatchIntent) => FactorResult> = {
  location: scoreLocation,
  budget: scoreBudget,
  bhk: scoreBHK,
  timeline: scoreTimeline,
  propertyType: scorePropertyType,
  preferences: scorePreferences,
  pricePerSqft: scorePricePerSqft,
}

export function getWeightedMatchDetails(project: Project, intent: MatchIntent | null | undefined): WeightedMatchBreakdown {
  const { hasRatings, ...weights } = getEffectiveWeights(intent?.importanceRatings)

  if (!intent) {
    return {
      totalScore: 0, weights, hasRatings, qualityMultiplier: 1,
      criteria: {
        location: { score: 0, weight: weights.location, contribution: 0, reason: 'No intent data', specified: false },
        budget: { score: 0, weight: weights.budget, contribution: 0, reason: 'No intent data', specified: false },
        bhk: { score: 0, weight: weights.bhk, contribution: 0, reason: 'No intent data', specified: false },
        timeline: { score: 0, weight: weights.timeline, contribution: 0, reason: 'No intent data', specified: false },
        propertyType: { score: 0, weight: weights.propertyType, contribution: 0, reason: 'No intent data', specified: false },
        preferences: { score: 0, weight: weights.preferences, contribution: 0, reason: 'No intent data', specified: false },
        pricePerSqft: { score: 0, weight: weights.pricePerSqft, contribution: 0, reason: 'No intent data', specified: false },
      },
    }
  }

  // Hard filter: city must match
  if (!sameCity(project.city, intent.city)) {
    return {
      totalScore: 0, weights, hasRatings, qualityMultiplier: 1,
      criteria: {
        location: { score: 0, weight: weights.location, contribution: 0, reason: 'Different city', specified: true },
        budget: { score: 0, weight: weights.budget, contribution: 0, reason: 'Different city', specified: true },
        bhk: { score: 0, weight: weights.bhk, contribution: 0, reason: 'Different city', specified: true },
        timeline: { score: 0, weight: weights.timeline, contribution: 0, reason: 'Different city', specified: true },
        propertyType: { score: 0, weight: weights.propertyType, contribution: 0, reason: 'Different city', specified: true },
        preferences: { score: 0, weight: weights.preferences, contribution: 0, reason: 'Different city', specified: true },
        pricePerSqft: { score: 0, weight: weights.pricePerSqft, contribution: 0, reason: 'Different city', specified: true },
      },
    }
  }

  const criteria = {} as Record<CriterionKey, CriterionScore>
  let weightedSum = 0
  let weightSum = 0

  for (const key of Object.keys(weights) as CriterionKey[]) {
    const { score, reason, specified } = SCORE_FUNCTIONS[key](project, intent)
    const weight = weights[key]
    criteria[key] = { score, weight, contribution: 0, reason, specified }
    if (specified) {
      weightedSum += weight * score
      weightSum += weight
    }
  }

  // Quality adjustment (RERA + litigation)
  const qm = qualityMultiplier(project)

  // No preferences at all → neutral score rather than a 50-weighted average.
  if (weightSum === 0) {
    return {
      totalScore: 50,
      weights,
      criteria,
      hasRatings,
      qualityMultiplier: qm,
      noPreferences: true,
    }
  }

  // Exclude unspecified factors and renormalize over the ones the buyer gave.
  const totalScore = Math.round(Math.min(100, (weightedSum / weightSum) * qm))

  for (const key of Object.keys(criteria) as CriterionKey[]) {
    const c = criteria[key]
    c.contribution = c.specified ? Math.round((c.weight / weightSum) * c.score * qm * 10) / 10 : 0
  }

  return { totalScore, weights, criteria, hasRatings, qualityMultiplier: qm }
}

export function getWeightedMatchPercent(project: Project, intent: MatchIntent | null | undefined): number {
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
    .filter(c => c.specified && c.score < TIER_GOOD && c.reason !== 'Different city')
    .sort((a, c) => a.score - c.score)[0]
  return worst?.reason ?? null
}

export function smartRankWeighted(projects: Project[], intent: MatchIntent | null | undefined): Array<{ id: string; percent: number; breakdown: WeightedMatchBreakdown }> {
  return projects
    .map(p => {
      const breakdown = getWeightedMatchDetails(p, intent)
      return { id: p.id, percent: breakdown.totalScore, breakdown }
    })
    .filter(s => s.percent >= TIER_FAIR)
    .sort((a, b) => b.percent - a.percent)
}
