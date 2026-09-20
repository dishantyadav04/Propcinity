import { ImportanceRatings } from '@/types/user'

export type CriterionKey = keyof ImportanceRatings

export interface PersonalizedWeights {
  location: number
  budget: number
  bhk: number
  timeline: number
  propertyType: number
  preferences: number
}

export interface CriterionScore {
  score: number          // 0-100 normalized score for this criterion
  weight: number         // personalized weight percentage
  contribution: number   // weight * score / 100 = contribution to final score
  reason: string         // human-readable explanation
}

export interface WeightedMatchBreakdown {
  totalScore: number
  weights: PersonalizedWeights
  criteria: Record<CriterionKey, CriterionScore>
  hasRatings: boolean    // false if using fallback hardcoded weights
  qualityMultiplier: number  // RERA/litigation bonus/penalty
}

// Default hardcoded weights (fallback when no importance ratings exist)
export const DEFAULT_WEIGHTS: PersonalizedWeights = {
  location: 25,
  budget: 25,
  bhk: 20,
  timeline: 10,
  propertyType: 10,
  preferences: 10,
}

/**
 * Calculate personalized weights from user's importance ratings (1-5 scale).
 * Converts ratings to percentage weights that sum to 100.
 */
export function calculatePersonalizedWeights(ratings: ImportanceRatings): PersonalizedWeights {
  const total = ratings.location + ratings.budget + ratings.bhk +
    ratings.timeline + ratings.propertyType + ratings.preferences

  // If all ratings are 0 or total is 0, return defaults
  if (total <= 0) return { ...DEFAULT_WEIGHTS }

  return {
    location: (ratings.location / total) * 100,
    budget: (ratings.budget / total) * 100,
    bhk: (ratings.bhk / total) * 100,
    timeline: (ratings.timeline / total) * 100,
    propertyType: (ratings.propertyType / total) * 100,
    preferences: (ratings.preferences / total) * 100,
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
