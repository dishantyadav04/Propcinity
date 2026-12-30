// Redis-backed caching primitives for the public MahaRERA live lookup path.
//
// Layering:
//  - Lookup entries (`rera:lookup:entry:*`) cache the full lookup response for SWR serving.
//  - Negative/failure entries (`rera:lookup:error:*`) short-circuit repeated misses/outages.
//  - Recent-refresh markers (`rera:lookup:recent:*`) throttle explicit refresh=1 requests.
//  - Locks (`rera:refresh-lock:*`) prevent duplicate MahaRERA fan-outs across serverless instances.
//  - Directory search entries (`rera:dirsearch:entry:*`) cache the CAPTCHA-prone HTML directory scrape.
//  - View-ID map (`rera:viewid:*`) lets partial dossiers skip the directory scrape on the next fetch.
//
// Everything is best-effort: if Upstash is not configured or errors, callers fall back to the
// live path / Supabase snapshot instead of failing the request.

import { getRedis } from '@/lib/redis'
import { parseMahaReraNumber, parseMahaReraViewId } from '@/lib/rera/rera-id'
import { PARTIAL_SNAPSHOT_TTL_MS, SNAPSHOT_TTL_MS } from '@/lib/rera/snapshot-freshness'

/** How long a stale full snapshot may still be served while a background refresh runs. */
export const LIVE_LOOKUP_SWR_MS = 7 * 24 * 60 * 60 * 1000
/** Stale partial (directory-only) summaries are served while a full upgrade runs in background. */
export const PARTIAL_LOOKUP_SWR_MS = 6 * 60 * 60 * 1000

/** Directory HTML search results are stable for a day, then refreshed in the background. */
export const DIRECTORY_SEARCH_TTL_MS = 24 * 60 * 60 * 1000
export const DIRECTORY_SEARCH_SWR_MS = 7 * 24 * 60 * 60 * 1000

export const NEGATIVE_CACHE_TTL_SECONDS = 15 * 60
export const FAILURE_CACHE_TTL_SECONDS = 2 * 60
export const REFRESH_RECENT_TTL_SECONDS = 5 * 60
export const REFRESH_LOCK_TTL_SECONDS = 90
export const VIEW_ID_TTL_SECONDS = 7 * 24 * 60 * 60

const FULL_LOOKUP_ENTRY_TTL_SECONDS =
  Math.ceil((SNAPSHOT_TTL_MS + LIVE_LOOKUP_SWR_MS) / 1000) + 24 * 60 * 60
const PARTIAL_LOOKUP_ENTRY_TTL_SECONDS =
  Math.ceil((PARTIAL_SNAPSHOT_TTL_MS + PARTIAL_LOOKUP_SWR_MS) / 1000) + 60 * 60
const DIRECTORY_ENTRY_TTL_SECONDS =
  Math.ceil((DIRECTORY_SEARCH_TTL_MS + DIRECTORY_SEARCH_SWR_MS) / 1000) + 24 * 60 * 60

const LOOKUP_ENTRY_PREFIX = 'rera:lookup:entry:'
const LOOKUP_ERROR_PREFIX = 'rera:lookup:error:'
const LOOKUP_RECENT_PREFIX = 'rera:lookup:recent:'
const REFRESH_LOCK_PREFIX = 'rera:refresh-lock:'
const DIRECTORY_ENTRY_PREFIX = 'rera:dirsearch:entry:'
const VIEW_ID_PREFIX = 'rera:viewid:'
const STATS_PREFIX = 'rera:cache:stats:'

export interface CachedEntry<T> {
  value: T
  storedAt: number
  partial?: boolean
}

export type CachedLookupErrorCode = 'not_found' | 'captcha_required' | 'upstream_error'

export interface CachedLookupError {
  code: CachedLookupErrorCode
  message: string
}

export const NO_REDIS_LOCK = 'no-redis-lock'

/** Canonical cache key for any user lookup (RERA number, view URL/ID, or normalized name). */
export function lookupCacheKey(rawQuery: string): string {
  const trimmed = rawQuery.trim()
  const reraNumber = parseMahaReraNumber(trimmed)
  if (reraNumber) return lookupIdCacheKey(reraNumber)
  const viewId = parseMahaReraViewId(trimmed)
  if (viewId !== null) return lookupViewCacheKey(viewId)
  return `q:${trimmed.toLowerCase().replace(/\s+/g, ' ')}`
}

export function lookupIdCacheKey(reraId: string): string {
  return `id:${reraId.trim().toUpperCase()}`
}

export function lookupViewCacheKey(viewId: number): string {
  return `view:${viewId}`
}

export function directorySearchCacheKey(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, ' ')
}

async function safeGet<T>(key: string): Promise<T | null> {
  const redis = getRedis()
  if (!redis) return null
  try {
    return (await redis.get<T>(key)) ?? null
  } catch {
    return null
  }
}

async function safeSet(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  const redis = getRedis()
  if (!redis) return
  try {
    await redis.set(key, value, { ex: Math.max(1, Math.floor(ttlSeconds)) })
  } catch {
    // Best-effort cache write.
  }
}

async function safeDel(key: string): Promise<void> {
  const redis = getRedis()
  if (!redis) return
  try {
    await redis.del(key)
  } catch {
    // Best-effort.
  }
}

export async function getLookupCacheEntry<T>(cacheKey: string): Promise<CachedEntry<T> | null> {
  const entry = await safeGet<CachedEntry<T>>(`${LOOKUP_ENTRY_PREFIX}${cacheKey}`)
  if (!entry || typeof entry !== 'object' || typeof entry.storedAt !== 'number') return null
  return entry
}

export async function setLookupCacheEntry<T>(
  cacheKey: string,
  value: T,
  partial: boolean,
): Promise<void> {
  const entry: CachedEntry<T> = { value, storedAt: Date.now(), partial }
  await safeSet(
    `${LOOKUP_ENTRY_PREFIX}${cacheKey}`,
    entry,
    partial ? PARTIAL_LOOKUP_ENTRY_TTL_SECONDS : FULL_LOOKUP_ENTRY_TTL_SECONDS,
  )
}

export async function getCachedLookupError(cacheKey: string): Promise<CachedLookupError | null> {
  const error = await safeGet<CachedLookupError>(`${LOOKUP_ERROR_PREFIX}${cacheKey}`)
  if (!error || typeof error !== 'object' || typeof error.message !== 'string') return null
  if (
    error.code !== 'not_found' &&
    error.code !== 'captcha_required' &&
    error.code !== 'upstream_error'
  ) {
    return null
  }
  return error
}

export async function setCachedLookupError(
  cacheKey: string,
  code: CachedLookupErrorCode,
  message: string,
): Promise<void> {
  const ttl =
    code === 'not_found' ? NEGATIVE_CACHE_TTL_SECONDS : FAILURE_CACHE_TTL_SECONDS
  await safeSet(`${LOOKUP_ERROR_PREFIX}${cacheKey}`, { code, message }, ttl)
}

export async function clearCachedLookupError(cacheKey: string): Promise<void> {
  await safeDel(`${LOOKUP_ERROR_PREFIX}${cacheKey}`)
}

/**
 * Acquires a short cross-instance lock. Returns a token to pass to `releaseRefreshLock`,
 * `NO_REDIS_LOCK` when Redis is unavailable (fail open), or null when another instance holds it.
 */
export async function acquireRefreshLock(key: string): Promise<string | null> {
  const redis = getRedis()
  if (!redis) return NO_REDIS_LOCK
  const token =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  try {
    const result = await redis.set(`${REFRESH_LOCK_PREFIX}${key}`, token, {
      nx: true,
      ex: REFRESH_LOCK_TTL_SECONDS,
    })
    return result ? token : null
  } catch {
    // Redis failure should not block lookups.
    return NO_REDIS_LOCK
  }
}

export async function releaseRefreshLock(key: string, token: string): Promise<void> {
  if (!token || token === NO_REDIS_LOCK) return
  const redis = getRedis()
  if (!redis) return
  try {
    const fullKey = `${REFRESH_LOCK_PREFIX}${key}`
    const current = await redis.get<string>(fullKey)
    if (current === token) await redis.del(fullKey)
  } catch {
    // Lock will expire on its own.
  }
}

export async function hasRecentRefresh(cacheKey: string): Promise<boolean> {
  const value = await safeGet<unknown>(`${LOOKUP_RECENT_PREFIX}${cacheKey}`)
  return Boolean(value)
}

export async function markRefreshCompleted(cacheKeys: string[]): Promise<void> {
  await Promise.all(
    cacheKeys.map((key) =>
      safeSet(`${LOOKUP_RECENT_PREFIX}${key}`, Date.now(), REFRESH_RECENT_TTL_SECONDS),
    ),
  )
}

export async function getCachedViewId(rawReraId: string): Promise<number | null> {
  const reraId = rawReraId.trim().toUpperCase()
  if (!reraId) return null
  const value = await safeGet<number | string>(`${VIEW_ID_PREFIX}${reraId}`)
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

export async function setCachedViewId(rawReraId: string, viewId: number): Promise<void> {
  const reraId = rawReraId.trim().toUpperCase()
  if (!reraId || !Number.isFinite(viewId) || viewId <= 0) return
  await safeSet(`${VIEW_ID_PREFIX}${reraId}`, viewId, VIEW_ID_TTL_SECONDS)
}

export async function getDirectoryCacheEntry<T>(cacheKey: string): Promise<CachedEntry<T> | null> {
  const entry = await safeGet<CachedEntry<T>>(`${DIRECTORY_ENTRY_PREFIX}${cacheKey}`)
  if (!entry || typeof entry !== 'object' || typeof entry.storedAt !== 'number') return null
  return entry
}

export async function setDirectoryCacheEntry<T>(cacheKey: string, value: T): Promise<void> {
  const entry: CachedEntry<T> = { value, storedAt: Date.now() }
  await safeSet(`${DIRECTORY_ENTRY_PREFIX}${cacheKey}`, entry, DIRECTORY_ENTRY_TTL_SECONDS)
}

export type ReraCacheEvent =
  | 'fresh_hit'
  | 'stored_hit'
  | 'swr_hit'
  | 'error_hit'
  | 'lock_fallback'
  | 'lock_wait_hit'
  | 'throttled_refresh'
  | 'stale_fallback'
  | 'upstream_ok'
  | 'partial_ok'
  | 'upstream_error'
  | 'background_refresh_ok'
  | 'background_refresh_error'
  | 'dir_fresh_hit'
  | 'dir_swr_hit'
  | 'dir_background_refresh_ok'
  | 'dir_background_refresh_error'

const STATS_TTL_SECONDS = 14 * 24 * 60 * 60

function statsKey(day: string = new Date().toISOString().slice(0, 10)): string {
  return `${STATS_PREFIX}${day}`
}

/** Best-effort daily counter for cache observability (never blocks the request). */
export async function recordReraCacheEvent(event: ReraCacheEvent): Promise<void> {
  const redis = getRedis()
  if (!redis) return
  try {
    const key = statsKey()
    await redis.hincrby(key, event, 1)
    await redis.expire(key, STATS_TTL_SECONDS)
  } catch {
    // Observability is best-effort.
  }
}

export async function getReraCacheStats(
  day: string = new Date().toISOString().slice(0, 10),
): Promise<Record<string, number>> {
  const redis = getRedis()
  if (!redis) return {}
  try {
    const raw = await redis.hgetall<Record<string, unknown>>(statsKey(day))
    if (!raw) return {}
    const stats: Record<string, number> = {}
    for (const [key, value] of Object.entries(raw)) {
      const n = Number(value)
      if (Number.isFinite(n)) stats[key] = n
    }
    return stats
  } catch {
    return {}
  }
}
