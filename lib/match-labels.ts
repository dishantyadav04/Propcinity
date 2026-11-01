import type { CriterionKey } from '@/lib/match-score'

/** Human labels for the six factors the weighted Match % scorer uses. */
export const CRITERIA_LABELS: Record<CriterionKey, string> = {
  location: 'Location',
  budget: 'Budget',
  bhk: 'Configuration',
  timeline: 'Possession timeline',
  propertyType: 'Property type',
  preferences: 'Amenity preferences',
}

/** Plain-language description of what each factor measures. */
export const CRITERIA_DESCRIPTIONS: Record<CriterionKey, string> = {
  location: 'Your preferred areas in your city.',
  budget: 'Whether the price sits inside the budget you set.',
  bhk: 'The BHK configuration you asked for.',
  timeline: 'Whether possession lands near the date you need.',
  propertyType: 'Apartment, villa or plot.',
  preferences: 'The amenities you said matter to you.',
}

/** Display order: the same order in the card panel and on the detail page. */
export const CRITERIA_ORDER: CriterionKey[] = [
  'location',
  'budget',
  'bhk',
  'timeline',
  'propertyType',
  'preferences',
]
