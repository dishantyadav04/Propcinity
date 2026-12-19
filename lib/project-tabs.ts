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
  'finance',
  'builder',
] as const

export type ProjectTabId = (typeof PROJECT_TAB_IDS)[number]

const TAB_SET = new Set<string>(PROJECT_TAB_IDS)

/**
 * Resolves a URL hash (e.g. `#finance`, `#section-rera`, `#bank-approvals`) to a valid ProjectTabId.
 * Legacy `#bank-approvals` links are mapped to `'finance'` so old bookmarks keep working.
 */
export function resolveProjectTabHash(hash: string): ProjectTabId | null {
  const cleaned = hash.replace(/^#(?:section-)?/, '').trim()
  if (!cleaned) return null
  const mapped = cleaned === 'bank-approvals' ? 'finance' : cleaned
  return TAB_SET.has(mapped) ? (mapped as ProjectTabId) : null
}
