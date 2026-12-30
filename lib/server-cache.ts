// Generic Redis-backed cache-aside helper for expensive/public server reads
// (Supabase queries, mostly). Generalizes the pattern already used in
// app/api/nearby/route.ts so every route doesn't hand-roll it slightly
// differently.
//
// Behavior:
//  - cache hit inside ttlMs      -> return immediately, no fetcher call
//  - hit but past ttlMs,
//    within staleWhileRevalidateMs -> return the stale value immediately,
//                                      revalidate in the background
//  - miss (or past the SWR window) -> call fetcher, store, return
//  - concurrent misses for the same key are de-duped into one fetcher call
//  - a rejected fetcher is never cached (so a transient DB error isn't
//    "remembered" for the full TTL)
//  - if Redis isn't configured, falls back to calling the fetcher directly

import { getRedis } from './redis'

type CacheEntry<T> = { value: T; storedAt: number }

type CacheOptions = {
  /** How long past ttlMs a stale value may still be served while a background refresh runs. */
  staleWhileRevalidateMs?: number
}

// Module-level so concurrent requests within the same server instance share
// in-flight fetches, regardless of which route triggered them.
const inFlight = new Map<string, Promise<unknown>>()

export async function cached<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  options: CacheOptions = {}
): Promise<T> {
  const redis = getRedis()
  if (!redis) {
    return fetcher()
  }

  let entry: CacheEntry<T> | null = null
  try {
    entry = (await redis.get(key)) as CacheEntry<T> | null
  } catch {
    entry = null
  }

  const now = Date.now()

  if (entry) {
    const age = now - entry.storedAt
    if (age <= ttlMs) {
      return entry.value
    }

    const swrMs = options.staleWhileRevalidateMs ?? 0
    if (swrMs > 0 && age <= ttlMs + swrMs) {
      // Serve stale immediately; refresh in the background without
      // blocking (or failing) the current request.
      void dedupedFetch(key, fetcher, computeRedisTtlMs(ttlMs, swrMs)).catch(() => {})
      return entry.value
    }
  }

  return dedupedFetch(key, fetcher, computeRedisTtlMs(ttlMs, options.staleWhileRevalidateMs ?? 0))
}

/**
 * Compute a bounded Redis key expiry with ±10% jitter so keys don't live
 * forever in Upstash and synchronized bursts don't expire at the exact same
 * millisecond (cache stampede protection).
 */
function computeRedisTtlMs(ttlMs: number, swrMs: number): number {
  const baseMs = Math.max(10_000, ttlMs + swrMs + Math.min(ttlMs, 5 * 60 * 1000))
  const jitterFactor = 0.9 + Math.random() * 0.2
  return Math.round(baseMs * jitterFactor)
}

async function dedupedFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  redisTtlMs: number,
): Promise<T> {
  const existing = inFlight.get(key) as Promise<T> | undefined
  if (existing) return existing

  const promise = (async () => {
    try {
      const value = await fetcher()
      await store(key, value, redisTtlMs)
      return value
    } finally {
      inFlight.delete(key)
    }
  })()

  inFlight.set(key, promise)
  return promise
}

async function store<T>(key: string, value: T, redisTtlMs: number): Promise<void> {
  const redis = getRedis()
  if (!redis) return
  // Never cache "not found" — otherwise a freshly published post 404s until the TTL expires
  if (value === null || value === undefined) return
  try {
    await redis.set(key, { value, storedAt: Date.now() } satisfies CacheEntry<T>, {
      px: redisTtlMs,
    })
  } catch {
    // Cache writes are best-effort — never fail the request over this.
  }
}

/**
 * Bust one exact key, or every key under a prefix when given a trailing `*`
 * (e.g. `projects:list:*`). Prefers non-blocking `SCAN` when available and
 * falls back to `KEYS` for minimal test mocks.
 */
export async function invalidateCache(keyOrPattern: string): Promise<void> {
  const redis = getRedis()
  if (!redis) return
  try {
    if (keyOrPattern.endsWith('*')) {
      const matchedKeys: string[] = []
      if (typeof redis.scan === 'function') {
        let cursor: string | number = 0
        let iterations = 0
        do {
          const scanResult: [string, string[]] = await redis.scan(cursor, {
            match: keyOrPattern,
            count: 100,
          })
          const [nextCursor, batch] = scanResult
          if (Array.isArray(batch)) matchedKeys.push(...batch)
          cursor = nextCursor
          iterations++
        } while (String(cursor) !== '0' && iterations < 50)
      } else {
        const keys = await redis.keys(keyOrPattern)
        matchedKeys.push(...keys)
      }
      if (matchedKeys.length) await redis.del(...matchedKeys)
    } else {
      await redis.del(keyOrPattern)
    }
  } catch {
    // best-effort
  }
}