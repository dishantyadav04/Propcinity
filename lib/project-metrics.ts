import type { Project } from '@/types/project'

/** Cheapest unit price, or null when no priced unit exists. */
export function minUnitPrice(p: Project): number | null {
  const prices = (p.unitConfigs ?? []).map((u) => u.price).filter((n) => Number.isFinite(n) && n > 0)
  return prices.length ? Math.min(...prices) : null
}

/** Median price per sq ft across units, or null. */
export function medianPricePerSqft(p: Project): number | null {
  const vals = (p.unitConfigs ?? [])
    .map((u) => (u.pricePerSqFt > 0 ? u.pricePerSqFt : u.area > 0 ? u.price / u.area : 0))
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b)
  if (!vals.length) return null
  const mid = Math.floor(vals.length / 2)
  return vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2
}

/** Ready-to-move = 0 (earliest). Unknown date = null. */
export function possessionTime(p: Project): number | null {
  if (p.constructionStatus === 'ready_to_move') return 0
  const t = new Date(p.possessionDate).getTime()
  return Number.isFinite(t) ? t : null
}

/** Comparator that always puts "unknown" (null) last, in either direction. */
export function compareBy(fn: (p: Project) => number | null, dir: 'asc' | 'desc' = 'asc') {
  return (a: Project, b: Project) => {
    const x = fn(a)
    const y = fn(b)
    if (x == null && y == null) return 0
    if (x == null) return 1
    if (y == null) return -1
    return dir === 'asc' ? x - y : y - x
  }
}
