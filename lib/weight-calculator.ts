import { ImportanceRatings } from '@/types/user'

export type CriterionKey = keyof ImportanceRatings

export interface PersonalizedWeights {
  location: number
  budget: number
  bhk: number
  timeline: number
  propertyType: number
  preferences: number
  pricePerSqft: number
}

export interface CriterionScore {
  score: number          // 0-100 normalized score for this criterion
  weight: number         // personalized weight percentage
  contribution: number   // weight * score / 100 = contribution to final score
  reason: string         // human-readable explanation
  specified: boolean     // false when the buyer gave no preference for this criterion
}

export interface WeightedMatchBreakdown {
  totalScore: number
  weights: PersonalizedWeights
  criteria: Record<CriterionKey, CriterionScore>
  hasRatings: boolean    // false if using fallback hardcoded weights
  qualityMultiplier: number  // RERA/litigation bonus/penalty
  noPreferences?: boolean    // true when no criteria were specified (neutral 50)
}

// Default hardcoded weights (fallback when no importance ratings exist)
export const DEFAULT_WEIGHTS: PersonalizedWeights = {
  location: 22,
  budget: 20,
  bhk: 18,
  timeline: 10,
  propertyType: 10,
  preferences: 10,
  pricePerSqft: 10,
}

/** Ratings are 1-5; treat missing/legacy values as the neutral default. */
function rating(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 3
}

/**
 * Calculate personalized weights from user's importance ratings (1-5 scale).
 * Converts ratings to percentage weights that sum to 100.
 */
export function calculatePersonalizedWeights(ratings: ImportanceRatings): PersonalizedWeights {
  const r = {
    location: rating(ratings.location),
    budget: rating(ratings.budget),
    bhk: rating(ratings.bhk),
    timeline: rating(ratings.timeline),
    propertyType: rating(ratings.propertyType),
    preferences: rating(ratings.preferences),
    pricePerSqft: rating(ratings.pricePerSqft),
  }
  const total = r.location + r.budget + r.bhk +
    r.timeline + r.propertyType + r.preferences + r.pricePerSqft

  // If all ratings are 0 or total is 0, return defaults
  if (total <= 0) return { ...DEFAULT_WEIGHTS }

  return {
    location: (r.location / total) * 100,
    budget: (r.budget / total) * 100,
    bhk: (r.bhk / total) * 100,
    timeline: (r.timeline / total) * 100,
    propertyType: (r.propertyType / total) * 100,
    preferences: (r.preferences / total) * 100,
    pricePerSqft: (r.pricePerSqft / total) * 100,
  }
}

/**
 * Get effective weights — use personalized if ratings exist, otherwise defaults.
 */
export function getEffectiveWeights(importanceRatings?: ImportanceRatings): PersonalizedWeights & { hasRatings: boolean } {
  if (importanceRatings) {
    return { ...calculatePersonalizedWeights(importanceRatings), hasRatings: true }
  }
  return { ...DEFAULT_WEIGHTS, hasRatings: false }
}

/**
 * Format weights for display in the AI rank prompt.
 */
export function formatWeightsForPrompt(weights: PersonalizedWeights): string {
  const sorted = Object.entries(weights)
    .sort(([, a], [, b]) => b - a)
    .map(([key, val]) => `${key}: ${val.toFixed(1)}%`)
  return sorted.join(', ')
}
