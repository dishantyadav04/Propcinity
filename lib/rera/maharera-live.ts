import { after } from 'next/server'
import { CircuitBreaker, CircuitOpenError } from '@/lib/resilience'
import { logger } from '@/lib/logger'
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
  adminSaveReraDossier,
  getReraDossier,
  searchReraDossiers,
} from '@/services/rera-dossiers'
import { parseMahaReraNumber, parseMahaReraViewId } from '@/lib/rera/rera-id'
import { isSnapshotFresh, snapshotTtlMs } from '@/lib/rera/snapshot-freshness'
import { invalidateCache } from '@/lib/server-cache'
import { reraCacheKeys } from '@/lib/cache-keys'
import {
  acquireRefreshLock,
  clearCachedLookupError,
  DIRECTORY_SEARCH_SWR_MS,
  DIRECTORY_SEARCH_TTL_MS,
  directorySearchCacheKey,
  getCachedLookupError,
  getCachedViewId,
  getDirectoryCacheEntry,
  getLookupCacheEntry,
  hasRecentRefresh,
  LIVE_LOOKUP_SWR_MS,
  lookupCacheKey,
  lookupIdCacheKey,
  lookupViewCacheKey,
  markRefreshCompleted,
  PARTIAL_LOOKUP_SWR_MS,
  recordReraCacheEvent,
  releaseRefreshLock,
  setCachedLookupError,
  setCachedViewId,
  setDirectoryCacheEntry,
  setLookupCacheEntry,
  type CachedLookupError,
} from '@/lib/rera/rera-cache'

export { parseMahaReraNumber, parseMahaReraViewId } from '@/lib/rera/rera-id'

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

export interface LookupFullProjectOptions {
  refresh?: boolean
  storedFallback?: ReraProjectDossier | null
  /** Bypass the 5-minute recent-refresh throttle (used by cron pre-warming). */
  force?: boolean
}

export type CachedLookupOutcome =
  | { kind: 'hit'; result: FullLookupResult }
  | { kind: 'error'; error: CachedLookupError }

function toMatchSummary(match: LiveSearchMatch): LiveMatchSummary {
  return {
    reraId: match.reraId,
    name: match.name,
    promoter: match.promoter,
    district: match.district,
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

function orderMatches(matches: LiveSearchMatch[], primary: LiveSearchMatch): LiveMatchSummary[] {
  const rest = matches.filter((m) => m.reraId !== primary.reraId).map(toMatchSummary)
  return [toMatchSummary(primary), ...rest].slice(0, 10)
}

function storedResultFor(project: ReraProjectDossier): FullLookupResult {
  return {
    source: 'maharera_captured',
    project,
    matches: [toMatchSummaryFromDossier(project)],
  }
}

function scheduleAfter(task: () => Promise<void>): void {
  const run = () => {
    void task().catch((error) => {
      logger.warn('[maharera-live] background task failed:', { detail: error instanceof Error ? error.message : error })
    })
  }
  try {
    after(run)
  } catch {
    // Called outside a Next.js request scope (e.g. cron/tests): run fire-and-forget.
    run()
  }
}

const mahareraBreaker = new CircuitBreaker('maharera-upstream', {
  failureThreshold: 5,
  resetTimeoutMs: 60_000,
})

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
    const result = await mahareraBreaker.execute(() => fetchMahaReraProject(input))
    await setCachedViewId(result.reraId, input.viewId)
    try {
      const saved = await adminIngestReraCapture(result.envelope)
      // Do not use the lookup wildcard here: a live fetch must not wipe every other cached
      // project. The lookup entry for this project is written right after persistence.
      await Promise.all(
        reraCacheKeys(saved.reraId)
          .filter((key) => !key.startsWith('rera:lookup:'))
          .map((key) => invalidateCache(key)),
      )
    } catch (error) {
      logger.warn(`[maharera-live] could not persist ${result.reraId}:`, { detail: error })
    }
    return {
      project: result.dossier,
      reraId: result.reraId,
      endpointCount: result.endpointCount,
      plannedCount: result.plannedCount,
      failedCount: result.failed.length,
    }
  } catch (error) {
    if (error instanceof CircuitOpenError) {
      logger.warn('MahaRERA upstream circuit breaker open — failing fast', { viewId: input.viewId })
    }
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

async function persistPartialDossier(dossier: ReraProjectDossier): Promise<void> {
  if (dossier.mahareraViewId > 0) {
    await setCachedViewId(dossier.reraId, dossier.mahareraViewId)
  }
  try {
    await adminSaveReraDossier(dossier, {
      capturedAt: dossier.lastSyncedAt ?? new Date().toISOString(),
      source: 'manual-capture',
    })
    // Keep other projects' lookup entries intact; this dossier's cache entry is rewritten
    // by the caller once the lookup response is finalized.
    await Promise.all(
      reraCacheKeys(dossier.reraId)
        .filter((key) => !key.startsWith('rera:lookup:'))
        .map((key) => invalidateCache(key)),
    )
  } catch (error) {
    logger.warn(`[maharera-live] could not persist partial dossier for ${dossier.reraId}:`, { detail: error })
  }
}

async function writeLookupSuccess(
  query: string,
  result: FullLookupResult,
  options: { markRecent?: boolean } = {},
): Promise<void> {
  const partial =
    result.project.fieldCompleteness === 'partial' ||
    result.source === 'maharera_public_directory'
  const normalizedResult: FullLookupResult =
    partial && result.project.fieldCompleteness !== 'partial'
      ? { ...result, project: { ...result.project, fieldCompleteness: 'partial' } }
      : result

  const keys = new Set<string>([
    lookupCacheKey(query),
    lookupIdCacheKey(normalizedResult.project.reraId),
  ])
  if (normalizedResult.project.mahareraViewId > 0) {
    keys.add(lookupViewCacheKey(normalizedResult.project.mahareraViewId))
  }
  const keyList = [...keys]
  await Promise.all(keyList.map((key) => setLookupCacheEntry(key, normalizedResult, partial)))
  await Promise.all(keyList.map((key) => clearCachedLookupError(key)))
  if (options.markRecent !== false) {
    await markRefreshCompleted(keyList)
  }
}

async function scheduleBackgroundLookupRefresh(
  query: string,
  cacheKey: string,
  current: FullLookupResult,
): Promise<void> {
  const lockToken = await acquireRefreshLock(cacheKey)
  if (lockToken === null) {
    await recordReraCacheEvent('lock_wait_hit')
    return
  }
  scheduleAfter(async () => {
    try {
      const reraNumber = parseMahaReraNumber(query)
      const directViewId = !reraNumber ? parseMahaReraViewId(query) : null
      await executeLiveLookup({
        query,
        reraNumber,
        directViewId,
        storedRecord: current.project,
        storedFallback: null,
        cacheKey,
        markRecent: true,
      })
      await recordReraCacheEvent('background_refresh_ok')
    } catch (error) {
      logger.warn(`[maharera-live] background refresh failed for ${query}:`, { detail: error instanceof Error ? error.message : error })
      await recordReraCacheEvent('background_refresh_error')
    } finally {
      await releaseRefreshLock(cacheKey, lockToken)
    }
  })
}

async function checkLookupCache(
  query: string,
  cacheKey: string,
  options: { scheduleBackgroundRefresh: boolean },
): Promise<FullLookupResult | null> {
  const entry = await getLookupCacheEntry<FullLookupResult>(cacheKey)
  if (!entry) return null
  const result = entry.value
  if (!result || !result.project) return null

  const completeness =
    result.project.fieldCompleteness ?? (entry.partial ? 'partial' : 'full')
  const syncedMs = Date.parse(result.project.lastSyncedAt ?? '')
  const baseMs = Number.isFinite(syncedMs) ? syncedMs : entry.storedAt
  const ageMs = Date.now() - baseMs
  const ttlMs = snapshotTtlMs(completeness)
  const swrMs = completeness === 'partial' ? PARTIAL_LOOKUP_SWR_MS : LIVE_LOOKUP_SWR_MS

  if (ageMs < ttlMs) {
    await recordReraCacheEvent('fresh_hit')
    return result
  }

  if (ageMs < ttlMs + swrMs) {
    await recordReraCacheEvent('swr_hit')
    if (options.scheduleBackgroundRefresh) {
      await scheduleBackgroundLookupRefresh(query, cacheKey, result)
    }
    return result
  }

  return null
}

type DirectoryLookupResult = Awaited<ReturnType<typeof lookupMahaReraPublic>>

async function scheduleDirectoryBackgroundRefresh(
  query: string,
  cacheKey: string,
): Promise<void> {
  const lockToken = await acquireRefreshLock(`dir:${cacheKey}`)
  if (lockToken === null) return
  scheduleAfter(async () => {
    try {
      const fresh = await mahareraBreaker.execute(() => lookupMahaReraPublic(query))
      if (!fresh.blockedByCaptcha && fresh.matches.length > 0) {
        await setDirectoryCacheEntry(cacheKey, fresh)
        await recordReraCacheEvent('dir_background_refresh_ok')
      } else {
        await recordReraCacheEvent('dir_background_refresh_error')
      }
    } catch (error) {
      logger.warn('[maharera-live] directory background refresh failed:', { detail: error instanceof Error ? error.message : error })
      await recordReraCacheEvent('dir_background_refresh_error')
    } finally {
      await releaseRefreshLock(`dir:${cacheKey}`, lockToken)
    }
  })
}

/**
 * Cached wrapper around the CAPTCHA-prone MahaRERA HTML directory search. Successful
 * non-empty results are cached for 24h and refreshed in the background for up to 7d.
 */
export async function lookupDirectoryCached(rawQuery: string): Promise<DirectoryLookupResult> {
  const query = rawQuery.trim()
  const cacheKey = directorySearchCacheKey(query)
  const entry = await getDirectoryCacheEntry<DirectoryLookupResult>(cacheKey)
  if (entry && entry.value && Array.isArray(entry.value.matches)) {
    const ageMs = Date.now() - entry.storedAt
    if (ageMs <= DIRECTORY_SEARCH_TTL_MS) {
      await recordReraCacheEvent('dir_fresh_hit')
      return entry.value
    }
    if (ageMs <= DIRECTORY_SEARCH_TTL_MS + DIRECTORY_SEARCH_SWR_MS) {
      await recordReraCacheEvent('dir_swr_hit')
      await scheduleDirectoryBackgroundRefresh(query, cacheKey)
      return entry.value
    }
  }

  const fresh = await mahareraBreaker.execute(() => lookupMahaReraPublic(query))
  if (!fresh.blockedByCaptcha && fresh.matches.length > 0) {
    await setDirectoryCacheEntry(cacheKey, fresh)
  }
  return fresh
}

interface ExecuteLiveLookupInput {
  query: string
  reraNumber: string | null
  directViewId: number | null
  storedRecord: ReraProjectDossier | null
  storedFallback: ReraProjectDossier | null
  cacheKey: string
  markRecent: boolean
}

async function performLiveLookup(
  query: string,
  reraNumber: string | null,
  directViewId: number | null,
  storedRecord: ReraProjectDossier | null,
): Promise<FullLookupResult> {
  // Fast path: reuse a known numeric view ID (from the query, the stored snapshot, or the
  // Redis view-ID map) and skip the CAPTCHA-prone HTML directory search entirely.
  const knownViewId =
    directViewId ??
    (storedRecord && storedRecord.mahareraViewId > 0 ? storedRecord.mahareraViewId : null) ??
    (reraNumber ? await getCachedViewId(reraNumber) : null)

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
  let search: DirectoryLookupResult
  try {
    search = await lookupDirectoryCached(reraNumber ?? query)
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

  if (!primary) {
    throw new MahaReraLookupError(
      'not_found',
      `No MahaRERA project found matching "${query}".`,
    )
  }

  if (primary.viewId !== null) {
    await setCachedViewId(primary.reraId, primary.viewId)
  }

  if (primary.viewId === null) {
    const project = await partialFallback(primary)
    await persistPartialDossier(project)
    return {
      source: 'maharera_public_directory',
      project,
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
    logger.warn(`[maharera-live] full API fetch failed for ${primary.reraId}, serving public directory summary:`, { detail: error instanceof Error ? error.message : error })
    const project = await partialFallback(primary)
    await persistPartialDossier(project)
    return {
      source: 'maharera_public_directory',
      project,
      matches: orderMatches(search.matches, primary),
    }
  }
}

async function executeLiveLookup(input: ExecuteLiveLookupInput): Promise<FullLookupResult> {
  const { query, reraNumber, directViewId, storedRecord, storedFallback, cacheKey, markRecent } =
    input
  try {
    const result = await performLiveLookup(query, reraNumber, directViewId, storedRecord)
    await writeLookupSuccess(query, result, { markRecent })
    return result
  } catch (error) {
    if (error instanceof MahaReraLookupError) {
      if (
        error.code === 'not_found' ||
        error.code === 'captcha_required' ||
        error.code === 'upstream_error'
      ) {
        await setCachedLookupError(cacheKey, error.code, error.message)
        if (error.code !== 'not_found') {
          await recordReraCacheEvent('upstream_error')
        }
      }
    }
    if (storedFallback) {
      await recordReraCacheEvent('stale_fallback')
      return storedResultFor(storedFallback)
    }
    throw error
  }
}

const inFlightLookups = new Map<string, Promise<FullLookupResult>>()

/**
 * Resolves any user query (RERA number, project name, view URL/ID) into a complete dossier.
 *
 * - Uses a Redis-backed stale-while-revalidate cache (6h fresh full snapshots, 30m partial,
 *   served stale in the background up to 7d/6h respectively).
 * - Coalesces concurrent in-flight requests for the same query so duplicate upstream fan-outs
 *   never run in parallel, and uses a cross-instance Redis lock for refreshes.
 * - Reuses a stored snapshot's cached `mahareraViewId` on refresh/stale reload, skipping the
 *   HTML directory scrape (and avoiding directory CAPTCHAs).
 */
export async function lookupFullProject(
  rawQuery: string,
  options: LookupFullProjectOptions = {},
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
  const cacheKey = lookupCacheKey(query)
  const dedupeKey = `${options.refresh ? 'refresh:' : 'live:'}${cacheKey}`

  const existing = inFlightLookups.get(dedupeKey)
  if (existing) return existing

  const task = runLookupFullProject(query, reraNumber, directViewId, cacheKey, options).finally(
    () => {
      inFlightLookups.delete(dedupeKey)
    },
  )
  inFlightLookups.set(dedupeKey, task)
  return task
}

async function runLookupFullProject(
  query: string,
  reraNumber: string | null,
  directViewId: number | null,
  cacheKey: string,
  options: LookupFullProjectOptions,
): Promise<FullLookupResult> {
  // 1. Redis lookup cache (fresh or stale-within-SWR). Stale hits schedule a background refresh.
  if (!options.refresh) {
    const cached = await checkLookupCache(query, cacheKey, { scheduleBackgroundRefresh: true })
    if (cached) return cached
  }

  // 2. Stored snapshots act as a durable cache: serve them instantly while fresh. Even on a
  // forced refresh, check the stored copy so we can reuse its cached mahareraViewId.
  let storedRecord: ReraProjectDossier | null =
    options.storedFallback !== undefined ? options.storedFallback : null
  if (storedRecord === null && reraNumber) {
    storedRecord = await getReraDossier(reraNumber)
  } else if (storedRecord === null && directViewId !== null) {
    storedRecord = await findStoredByViewId(directViewId)
  }

  if (
    storedRecord &&
    !options.refresh &&
    isSnapshotFresh(storedRecord.lastSyncedAt, Date.now(), storedRecord.fieldCompleteness)
  ) {
    const result = storedResultFor(storedRecord)
    await writeLookupSuccess(query, result, { markRecent: false })
    await recordReraCacheEvent('stored_hit')
    return result
  }

  if (!options.refresh) {
    const cachedError = await getCachedLookupError(cacheKey)
    if (cachedError) {
      await recordReraCacheEvent('error_hit')
      if (storedRecord) return storedResultFor(storedRecord)
      throw new MahaReraLookupError(cachedError.code, cachedError.message)
    }

    return executeLiveLookup({
      query,
      reraNumber,
      directViewId,
      storedRecord,
      storedFallback: storedRecord,
      cacheKey,
      markRecent: true,
    })
  }

  // 3. Forced refresh: throttle repeated manual refreshes, then take the cross-instance lock.
  if (!options.force && (await hasRecentRefresh(cacheKey))) {
    await recordReraCacheEvent('throttled_refresh')
    const cached = await getLookupCacheEntry<FullLookupResult>(cacheKey)
    if (cached?.value?.project) return cached.value
    if (storedRecord) return storedResultFor(storedRecord)
  }

  const lockToken = await acquireRefreshLock(cacheKey)
  if (lockToken === null) {
    await recordReraCacheEvent('lock_wait_hit')
    const cached = await getLookupCacheEntry<FullLookupResult>(cacheKey)
    if (cached?.value?.project) return cached.value
    if (storedRecord) return storedResultFor(storedRecord)
    throw new MahaReraLookupError(
      'upstream_error',
      'A live refresh for this project is already in progress. Please try again shortly.',
    )
  }

  try {
    return await executeLiveLookup({
      query,
      reraNumber,
      directViewId,
      storedRecord,
      storedFallback: null,
      cacheKey,
      markRecent: true,
    })
  } finally {
    await releaseRefreshLock(cacheKey, lockToken)
  }
}

/**
 * Route-level cache shortcut used before rate limiting. Returns a fresh/SWR-cached dossier,
 * a brief cached negative/upstream error, or null when the live path should run.
 */
export async function tryCachedLookup(rawQuery: string): Promise<CachedLookupOutcome | null> {
  const query = rawQuery.trim()
  if (query.length < 3) return null
  const cacheKey = lookupCacheKey(query)

  const cached = await checkLookupCache(query, cacheKey, { scheduleBackgroundRefresh: true })
  if (cached) return { kind: 'hit', result: cached }

  const cachedError = await getCachedLookupError(cacheKey)
  if (cachedError) {
    await recordReraCacheEvent('error_hit')
    return { kind: 'error', error: cachedError }
  }

  return null
}

async function findStoredByViewId(viewId: number): Promise<ReraProjectDossier | null> {
  const matches = await searchReraDossiers(`/public/project/view/${viewId}`)
  return matches.find((m) => m.mahareraViewId === viewId) ?? null
}
