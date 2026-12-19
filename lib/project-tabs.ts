export const PROJECT_TAB_IDS = [
  'overview',
  'why-fits',
  'location',
  'amenities',
  'floor-plans',
  'pricing',
  'pros-cons',
  'legal',
  'rera',
  'builder',
] as const

export type ProjectTabId = (typeof PROJECT_TAB_IDS)[number]

export const FINANCE_TAB_IDS = [
  'cost-emi',
  'eligibility',
  'offers',
  'carry',
  'what-if',
  'risk',
] as const

export type FinanceTabId = (typeof FINANCE_TAB_IDS)[number]

const TAB_SET = new Set<string>(PROJECT_TAB_IDS)
const FINANCE_HASHES = new Set(['finance', 'bank-approvals'])

/**
 * Resolves a URL hash (e.g. `#pricing`, `#section-rera`) to a ProjectTabId in the top project section.
 */
export function resolveProjectTabHash(hash: string): ProjectTabId | null {
  const cleaned = hash.replace(/^#(?:section-)?/, '').trim()
  if (!cleaned) return null
  return TAB_SET.has(cleaned) ? (cleaned as ProjectTabId) : null
}

/**
 * True when a URL hash targets the standalone Finance section below the project section,
 * including legacy `#bank-approvals` links.
 */
export function isFinanceSectionHash(hash: string): boolean {
  const cleaned = hash.replace(/^#(?:section-)?/, '').trim()
  return FINANCE_HASHES.has(cleaned)
}
