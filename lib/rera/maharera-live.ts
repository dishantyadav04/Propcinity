import type { ReraProjectDossier } from '@/lib/rera/types'
import {
  buildDossierFromPublicMatch,
  lookupComplaintCount,
  lookupMahaReraPublic,
  type LiveSearchMatch,
} from '@/lib/rera/maharera-lookup'
import { fetchMahaReraProject } from '@/lib/rera/maharera-any'
import {
  adminIngestReraCapture,
  getReraDossier,
  searchReraDossiers,
} from '@/services/rera-dossiers'
import { parseMahaReraNumber } from '@/lib/rera/rera-id'
import { isSnapshotFresh } from '@/lib/rera/snapshot-freshness'
import { invalidateCache } from '@/lib/server-cache'
import { reraCacheKeys } from '@/lib/cache-keys'

export { parseMahaReraNumber } from '@/lib/rera/rera-id'

export type MahaReraLookupErrorCode =
  | 'invalid_query'
  | 'not_found'
  | 'captcha_required'
  | 'upstream_error'

export class MahaReraLookupError extends Error {
  constructor(
    readonly code: MahaReraLookupErrorCode,
    message: string,
  ) {
    super(message)
    this.name = 'MahaReraLookupError'
  }
}

export interface LiveMatchSummary {
  reraId: string
  name: string
  promoter: string
  district: string
}

export interface FullLookupResult {
  source: 'maharera_captured' | 'maharera_public_api' | 'maharera_public_directory'
  project: ReraProjectDossier
  matches: LiveMatchSummary[]
  endpointCount?: number
  plannedCount?: number
  failedCount?: number
}

/** Accepts a MahaRERA public view URL or a bare numeric view ID. */
export function parseMahaReraViewId(query: string): number | null {
  const trimmed = query.trim()
  const urlMatch = trimmed.match(/\/public\/project\/view\/(\d+)/i)
  if (urlMatch) return Number(urlMatch[1])
  if (/^\d{4,}$/.test(trimmed)) return Number(trimmed)
  return null
}

function toMatchSummary(match: LiveSearchMatch): LiveMatchSummary {
  return {
    reraId: match.reraId,
    name: match.name,
    promoter: match.promoter,
    district: match.district,
  }
}

function orderMatches(matches: LiveSearchMatch[], primary: LiveSearchMatch): LiveMatchSummary[] {
  const rest = matches.filter((m) => m.reraId !== primary.reraId).map(toMatchSummary)
  return [toMatchSummary(primary), ...rest].slice(0, 10)
}

async function fetchAndStoreFullProject(input: {
  viewId: number
  reraIdHint?: string
}): Promise<{
  project: ReraProjectDossier
  reraId: string
  endpointCount: number
  plannedCount: number
  failedCount: number
}> {
  try {
    const result = await fetchMahaReraProject(input)
    try {
      const saved = await adminIngestReraCapture(result.envelope)
      await Promise.all(reraCacheKeys(saved.reraId).map((key) => invalidateCache(key)))
    } catch (error) {
      console.warn(`[maharera-live] could not persist ${result.reraId}:`, error)
    }
    return {
      project: result.dossier,
      reraId: result.reraId,
      endpointCount: result.endpointCount,
      plannedCount: result.plannedCount,
      failedCount: result.failed.length,
    }
  } catch (error) {
    throw new MahaReraLookupError(
      'upstream_error',
      error instanceof Error
        ? `MahaRERA public API fetch failed: ${error.message}`
        : 'MahaRERA public API fetch failed.',
    )
  }
}

async function partialFallback(match: LiveSearchMatch): Promise<ReraProjectDossier> {
  const complaintCount = await lookupComplaintCount(match.name).catch(() => null)
  return buildDossierFromPublicMatch(match, complaintCount)
}

const inFlightLookups = new Map<string, Promise<FullLookupResult>>()

/**
 * Resolves any user query (RERA number, project name, view URL/ID) into a complete dossier.
 *
 * - Coalesces concurrent in-flight requests for the same query so duplicate upstream fan-outs
 *   never run in parallel.
 * - Reuses a stored snapshot's cached `mahareraViewId` on refresh/stale reload, skipping the
 *   HTML directory scrape (and avoiding directory CAPTCHAs).
 */
export async function lookupFullProject(
  rawQuery: string,
  options: { refresh?: boolean; storedFallback?: ReraProjectDossier | null } = {},
): Promise<FullLookupResult> {
  const query = rawQuery.trim()
  if (query.length < 3) {
    throw new MahaReraLookupError(
      'invalid_query',
      'Enter a RERA number or project name (at least 3 characters).',
    )
  }

  const reraNumber = parseMahaReraNumber(query)
  const directViewId = !reraNumber ? parseMahaReraViewId(query) : null
  const dedupeKey = `${options.refresh ? 'refresh:' : 'live:'}${
    reraNumber ?? (directViewId !== null ? `view:${directViewId}` : query.toLowerCase())
  }`

  const existing = inFlightLookups.get(dedupeKey)
  if (existing) return existing

  const task = runLookupFullProject(query, reraNumber, directViewId, options).finally(() => {
    inFlightLookups.delete(dedupeKey)
  })
  inFlightLookups.set(dedupeKey, task)
  return task
}

async function runLookupFullProject(
  query: string,
  reraNumber: string | null,
  directViewId: number | null,
  options: { refresh?: boolean; storedFallback?: ReraProjectDossier | null },
): Promise<FullLookupResult> {
  const storedResult = (project: ReraProjectDossier): FullLookupResult => ({
    source: 'maharera_captured',
    project,
    matches: [toMatchSummaryFromDossier(project)],
  })

  // Stored snapshots act as a cache: serve them instantly while fresh. Even on a forced refresh,
  // check the stored copy so we can reuse its cached mahareraViewId and skip HTML directory search.
  let storedRecord: ReraProjectDossier | null =
    options.storedFallback !== undefined ? options.storedFallback : null
  if (storedRecord === null && reraNumber) {
    storedRecord = await getReraDossier(reraNumber)
  } else if (storedRecord === null && directViewId !== null) {
    storedRecord = await findStoredByViewId(directViewId)
  }

  if (storedRecord && !options.refresh && isSnapshotFresh(storedRecord.lastSyncedAt)) {
    return storedResult(storedRecord)
  }

  const storedFallback = !options.refresh ? storedRecord : null

  try {
    // Fast path: if we already know the numeric view ID (either directly from the query or from
    // a previously stored snapshot for this RERA number), skip the HTML directory search entirely.
    const knownViewId =
      directViewId ??
      (storedRecord && storedRecord.mahareraViewId > 0 ? storedRecord.mahareraViewId : null)

    if (knownViewId !== null) {
      try {
        const full = await fetchAndStoreFullProject({
          viewId: knownViewId,
          reraIdHint: reraNumber ?? storedRecord?.reraId ?? undefined,
        })
        return {
          source: 'maharera_public_api',
          project: full.project,
          matches: [toMatchSummaryFromDossier(full.project)],
          endpointCount: full.endpointCount,
          plannedCount: full.plannedCount,
          failedCount: full.failedCount,
        }
      } catch (err) {
        // If this was a direct view ID query, propagate; if it came from a cached viewId that
        // may have gone stale, fall through to directory resolution.
        if (directViewId !== null) throw err
      }
    }

    // Directory search by RERA number or project name to resolve the view ID.
    let search: Awaited<ReturnType<typeof lookupMahaReraPublic>>
    try {
      search = await lookupMahaReraPublic(reraNumber ?? query)
    } catch (error) {
      throw new MahaReraLookupError(
        'upstream_error',
        error instanceof Error ? error.message : 'Failed to query MahaRERA public directory.',
      )
    }

    if (search.blockedByCaptcha) {
      throw new MahaReraLookupError(
        'captcha_required',
        reraNumber
          ? `MahaRERA's directory search is showing a CAPTCHA right now, so "${reraNumber}" could not be resolved automatically. Retry shortly.`
          : "MahaRERA's project-name search is showing a CAPTCHA right now. Enter the RERA number directly to fetch the dossier without using search.",
      )
    }

    if (search.matches.length === 0) {
      throw new MahaReraLookupError(
        'not_found',
        `No MahaRERA project found matching "${reraNumber ?? query}".`,
      )
    }

    let primary: LiveSearchMatch | undefined
    if (reraNumber) {
      primary = search.matches.find((m) => m.reraId.toUpperCase() === reraNumber)
      if (!primary) {
        throw new MahaReraLookupError(
          'not_found',
          `No MahaRERA project found with registration number "${reraNumber}".`,
        )
      }
    } else {
      primary = search.matches[0]
    }

    if (!primary || primary.viewId === null) {
      if (!primary) {
        throw new MahaReraLookupError(
          'not_found',
          `No MahaRERA project found matching "${query}".`,
        )
      }
      return {
        source: 'maharera_public_directory',
        project: await partialFallback(primary),
        matches: orderMatches(search.matches, primary),
      }
    }

    try {
      const full = await fetchAndStoreFullProject({
        viewId: primary.viewId,
        reraIdHint: reraNumber ?? primary.reraId,
      })

      return {
        source: 'maharera_public_api',
        project: full.project,
        matches: orderMatches(search.matches, primary),
        endpointCount: full.endpointCount,
        plannedCount: full.plannedCount,
        failedCount: full.failedCount,
      }
    } catch (error) {
      // The public directory already resolved the project; serve its partial dossier instead of
      // failing the whole lookup when the deeper public API is temporarily unavailable.
      console.warn(
        `[maharera-live] full API fetch failed for ${primary.reraId}, serving public directory summary:`,
        error instanceof Error ? error.message : error,
      )
      return {
        source: 'maharera_public_directory',
        project: await partialFallback(primary),
        matches: orderMatches(search.matches, primary),
      }
    }
  } catch (error) {
    if (storedFallback) return storedResult(storedFallback)
    throw error
  }
}

function toMatchSummaryFromDossier(dossier: ReraProjectDossier): LiveMatchSummary {
  return {
    reraId: dossier.reraId,
    name: dossier.name,
    promoter: dossier.promoterRawName,
    district: dossier.address.district,
  }
}

async function findStoredByViewId(viewId: number): Promise<ReraProjectDossier | null> {
  const matches = await searchReraDossiers(`/public/project/view/${viewId}`)
  return matches.find((m) => m.mahareraViewId === viewId) ?? null
}
