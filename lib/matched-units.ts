import { Project, UnitConfig } from '@/types/project'

/** Normalizes a BHK label for loose comparison, e.g. "2 BHK Apartment" -> "2bhk" */
export function normalizeBhk(label: string): string {
  return (label || '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

/**
 * Returns the unit configs in a project matching a given BHK label (e.g. "2BHK").
 * Matching is loose: "2BHK", "2 BHK Apartment", "2bhk-simplex" all match "2BHK".
 */
export function getMatchedUnitsForBhk(project: Project, bhk: string): UnitConfig[] {
  const target = normalizeBhk(bhk)
  return (project.unitConfigs || []).filter(u => normalizeBhk(u.type).startsWith(target))
}

/**
 * Returns the single representative (lowest-priced) unit for a BHK in a project,
 * or null if the project doesn't offer that BHK at all.
 */
export function getRepresentativeUnit(project: Project, bhk: string): UnitConfig | null {
  const matches = getMatchedUnitsForBhk(project, bhk)
  if (matches.length === 0) return null
  return matches.reduce((cheapest, u) => (u.price < cheapest.price ? u : cheapest), matches[0])
}

export type BhkMatchLevel = 'exact' | 'adjacent' | 'none'

const bhkNumber = (s: string): number | null => {
  const m = (s || '').toLowerCase().match(/(\d+(?:\.\d+)?)\s*bhk/)
  return m ? parseFloat(m[1]) : null
}

/**
 * Loose BHK matcher. Handles "3BHK", "3 BHK Apartment", "3.5 BHK", "4BHK+", "Studio".
 * exact    = a wanted BHK exists in the project ("4BHK+" matches any >= 4)
 * adjacent = a numeric BHK within ±1 exists (not exact)
 */
export function bhkMatchLevel(
  unitTypes: string[],
  wanted: string[]
): { level: BhkMatchLevel; matched?: string } {
  const units = unitTypes.map(t => (t || '').toLowerCase())
  const unitNums = units.map(bhkNumber).filter((n): n is number => n !== null)

  for (const w of wanted) {
    const wl = (w || '').toLowerCase()
    if (wl.startsWith('studio')) {
      if (units.some(u => u.includes('studio') || /\b1\s*rk\b/.test(u))) return { level: 'exact', matched: w }
      continue
    }
    const n = bhkNumber(wl)
    if (n === null) continue
    const plus = wl.includes('+')
    if (unitNums.some(u => (plus ? u >= n : u === n))) return { level: 'exact', matched: w }
  }

  for (const w of wanted) {
    const n = bhkNumber(w)
    if (n === null) continue
    if (unitNums.some(u => u !== n && Math.abs(u - n) <= 1)) return { level: 'adjacent', matched: w }
  }

  return { level: 'none' }
}
