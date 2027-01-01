// Single source of truth for "what is on the user's Dashboard".
//
// Dashboard = auto-matched Top N (ranked by Match %, minus anything the user
// removed)  +  anything the user added manually from Explorer.
//
// Both /dashboard and /explore import from here, so they can never disagree.

import { Project } from '@/types/project'
import type { UserIntent } from '@/types/user'
import { getWeightedMatchDetails, TIER_FAIR } from '@/lib/match-score'
import type { WeightedMatchBreakdown } from '@/lib/weight-calculator'
import {
  rankProperties,
  type PropertyScoreBreakdown,
  type PropertyScoreContext,
} from '@/lib/property-score'
import { storage, STORAGE_KEYS } from '@/lib/storage'
import { touchPicks, schedulePicksPush } from '@/lib/cloud-sync'

export const DASHBOARD_TOP_N = 10

export interface RankedProject {
  id: string
  percent: number
  breakdown: WeightedMatchBreakdown | PropertyScoreBreakdown
  project: Project
}

/** Rank every project by Match % (>= TIER_FAIR only). Ties: sooner possession, then lower price. */
export function rankProjectsByIntent(
  projects: Project[],
  intent: Partial<UserIntent> | null | undefined,
  precomputed?: Map<string, WeightedMatchBreakdown> // pass already-computed breakdowns to avoid scoring twice
): RankedProject[] {
  if (!intent) return []
  return projects
    .map((p) => {
      const breakdown = precomputed?.get(p.id) ?? getWeightedMatchDetails(p, intent)
      return { id: p.id, percent: breakdown.totalScore, breakdown, project: p }
    })
    .filter((s) => s.percent >= TIER_FAIR)
    .sort((a, b) => {
      if (b.percent !== a.percent) return b.percent - a.percent
      const aPos = new Date(a.project.possessionDate || '2099-12-31').getTime()
      const bPos = new Date(b.project.possessionDate || '2099-12-31').getTime()
      if (aPos !== bPos) return aPos - bPos
      const aPrice = a.project.unitConfigs?.[0]?.price ?? Infinity
      const bPrice = b.project.unitConfigs?.[0]?.price ?? Infinity
      return aPrice - bPrice
    })
}

/**
 * Rank projects for ALL users using the Adaptive 3-Pillar Property Score
 * (Buyer Brief + Financial Readiness/Value + MahaRERA Health).
 * Applies TIER_FAIR floor when the buyer has a brief, and ranks all eligible projects for guests.
 */
export function rankProjectsUnified(
  projects: Project[],
  ctx: Omit<PropertyScoreContext, 'allProjects' | 'benchmark' | 'unit'> & {
    precomputed?: Map<string, PropertyScoreBreakdown>
  } = {},
): RankedProject[] {
  const minScore = ctx.intent ? TIER_FAIR : 0
  return rankProperties(projects, { ...ctx, minScore })
}

/** The auto-matched Top N ids (rejected projects are skipped, so the next best fills the gap). */
export function getAutoMatchedIds(
  projects: Project[],
  ranked: RankedProject[],
  rejectedIds: string[]
): string[] {
  const rejected = new Set(rejectedIds)
  const available = projects.filter((p) => !rejected.has(p.id))
  const availableIds = new Set(available.map((p) => p.id))

  if (ranked.length > 0) {
    return ranked
      .filter((r) => availableIds.has(r.id))
      .slice(0, DASHBOARD_TOP_N)
      .map((r) => r.id)
  }

  // No intent (or nothing scored high enough): most-built projects first
  return [...available]
    .sort((a, b) => (b.constructionPercent || 0) - (a.constructionPercent || 0))
    .slice(0, DASHBOARD_TOP_N)
    .map((p) => p.id)
}

export interface DashboardIds {
  /** auto-matched, in rank order */
  autoIds: string[]
  /** manually added and NOT already in autoIds, in the order they were added */
  extraIds: string[]
  /** autoIds followed by extraIds — exactly what the Dashboard renders */
  allIds: string[]
  /** fast membership check for Explorer buttons */
  idSet: Set<string>
}

export function getDashboardIds(
  projects: Project[],
  ranked: RankedProject[],
  curatedIds: string[],
  rejectedIds: string[]
): DashboardIds {
  const rejected = new Set(rejectedIds)
  const known = new Set(projects.map((p) => p.id))
  const autoIds = getAutoMatchedIds(projects, ranked, rejectedIds)
  const autoSet = new Set(autoIds)

  const extraIds = curatedIds.filter(
    (id, i) =>
      known.has(id) &&
      !rejected.has(id) &&
      !autoSet.has(id) &&
      curatedIds.indexOf(id) === i // de-dupe
  )

  const allIds = [...autoIds, ...extraIds]
  return { autoIds, extraIds, allIds, idSet: new Set(allIds) }
}

// ─── Mutations (localStorage + one event so every page re-reads) ──────────

export const DASHBOARD_EVENT = 'curatedUpdated'

function notify() {
  if (typeof window === 'undefined') return
  touchPicks()          // stamp "changed now" so the newest device wins
  schedulePicksPush()   // upload to Supabase so other devices get it
  window.dispatchEvent(new Event(DASHBOARD_EVENT))
}

export function addToDashboard(id: string): void {
  const curated = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, [])
  if (!curated.includes(id)) storage.set(STORAGE_KEYS.CURATED_IDS, [...curated, id])

  const rejected = storage.get<string[]>(STORAGE_KEYS.REJECTED_IDS, [])
  if (rejected.includes(id)) {
    storage.set(STORAGE_KEYS.REJECTED_IDS, rejected.filter((r) => r !== id))
  }
  notify()
}

/** Bring back every match the user removed ("Restore removed matches"). */
export function restoreRemovedMatches(): void {
  storage.set(STORAGE_KEYS.REJECTED_IDS, [])
  notify()
}

/**
 * @param wasAutoMatched pass true when the project is currently in the auto Top N —
 *   it is then also added to the rejected list so it doesn't come straight back.
 */
export function removeFromDashboard(id: string, wasAutoMatched: boolean): void {
  const curated = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, [])
  if (curated.includes(id)) {
    storage.set(STORAGE_KEYS.CURATED_IDS, curated.filter((c) => c !== id))
  }

  const saved = storage.get<string[]>(STORAGE_KEYS.SAVED_IDS, [])
  if (saved.includes(id)) {
    storage.set(STORAGE_KEYS.SAVED_IDS, saved.filter((s) => s !== id))
  }

  if (wasAutoMatched) {
    const rejected = storage.get<string[]>(STORAGE_KEYS.REJECTED_IDS, [])
    if (!rejected.includes(id)) storage.set(STORAGE_KEYS.REJECTED_IDS, [...rejected, id])
  }
  notify()
}
