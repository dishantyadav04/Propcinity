import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReraProjectDossier } from '@/lib/rera/types'

const state = vi.hoisted(() => {
  const store = new Map<string, unknown>()
  return {
    store,
    reset: () => store.clear(),
    redis: {
      get: async (key: string) => (store.has(key) ? store.get(key) : null),
      set: async (
        key: string,
        value: unknown,
        options?: { nx?: boolean; ex?: number },
      ) => {
        if (options?.nx && store.has(key)) return null
        store.set(key, value)
        return 'OK'
      },
      del: async (...keys: string[]) => {
        let removed = 0
        for (const key of keys) {
          if (store.delete(key)) removed += 1
        }
        return removed
      },
      keys: async (pattern: string) => {
        if (!pattern.endsWith('*')) return store.has(pattern) ? [pattern] : []
        const prefix = pattern.slice(0, -1)
        return [...store.keys()].filter((key) => key.startsWith(prefix))
      },
      hincrby: async (key: string, field: string, increment: number) => {
        const current = (store.get(key) as Record<string, number> | undefined) ?? {}
        const next = (current[field] ?? 0) + increment
        current[field] = next
        store.set(key, current)
        return next
      },
      hgetall: async (key: string) => (store.get(key) as Record<string, number>) ?? null,
      expire: async () => true,
    },
  }
})

vi.mock('@/lib/redis', () => ({
  getRedis: () => state.redis,
}))

import {
  acquireRefreshLock,
  clearCachedLookupError,
  directorySearchCacheKey,
  getCachedLookupError,
  getCachedViewId,
  getDirectoryCacheEntry,
  getLookupCacheEntry,
  getReraCacheStats,
  hasRecentRefresh,
  lookupCacheKey,
  markRefreshCompleted,
  recordReraCacheEvent,
  releaseRefreshLock,
  setCachedLookupError,
  setCachedViewId,
  setDirectoryCacheEntry,
  setLookupCacheEntry,
} from '@/lib/rera/rera-cache'
import {
  clearPortalLookupCache,
  getPortalLookupCache,
  normalizePortalLookupQuery,
  putPortalLookupCache,
} from '@/lib/rera/portal-lookup-cache'

function dossier(overrides: Partial<ReraProjectDossier> = {}): ReraProjectDossier {
  return {
    reraId: 'P52100018529',
    mahareraViewId: 12345,
    lastSyncedAt: new Date().toISOString(),
    fieldCompleteness: 'full',
    ...overrides,
  } as ReraProjectDossier
}

describe('RERA lookup cache keys & entries', () => {
  beforeEach(() => {
    state.reset()
    clearPortalLookupCache()
  })

  it('normalizes RERA IDs, view URLs, and project names into canonical keys', () => {
    expect(lookupCacheKey(' p52100018529 ')).toBe('id:P52100018529')
    expect(
      lookupCacheKey('https://maharerait.maharashtra.gov.in/public/project/view/12345'),
    ).toBe('view:12345')
    expect(lookupCacheKey('  Skyline   Residency  ')).toBe('q:skyline residency')
    expect(directorySearchCacheKey('  Skyline   Residency ')).toBe('skyline residency')
  })

  it('round-trips cached lookup entries with a partial flag', async () => {
    await setLookupCacheEntry('id:P52100018529', { value: 1 }, false)
    expect(await getLookupCacheEntry<{ value: number }>('id:P52100018529')).toMatchObject({
      value: { value: 1 },
      partial: false,
    })

    await setLookupCacheEntry('id:P52100018529', { value: 2 }, true)
    expect(await getLookupCacheEntry<{ value: number }>('id:P52100018529')).toMatchObject({
      value: { value: 2 },
      partial: true,
    })
  })

  it('caches and clears short-lived negative/failure errors', async () => {
    await setCachedLookupError('id:P52100018529', 'not_found', 'No project found')
    expect(await getCachedLookupError('id:P52100018529')).toEqual({
      code: 'not_found',
      message: 'No project found',
    })
    await clearCachedLookupError('id:P52100018529')
    expect(await getCachedLookupError('id:P52100018529')).toBeNull()
  })

  it('acquires and releases a cross-instance refresh lock', async () => {
    const token = await acquireRefreshLock('id:P52100018529')
    expect(token).toBeTruthy()
    expect(await acquireRefreshLock('id:P52100018529')).toBeNull()
    await releaseRefreshLock('id:P52100018529', token as string)
    expect(await acquireRefreshLock('id:P52100018529')).toBeTruthy()
  })

  it('tracks recent refresh markers and cached view IDs', async () => {
    expect(await hasRecentRefresh('id:P52100018529')).toBe(false)
    await markRefreshCompleted(['id:P52100018529'])
    expect(await hasRecentRefresh('id:P52100018529')).toBe(true)

    expect(await getCachedViewId('p52100018529')).toBeNull()
    await setCachedViewId('p52100018529', 98765)
    expect(await getCachedViewId('P52100018529')).toBe(98765)
  })

  it('round-trips directory search entries and records daily stats', async () => {
    await setDirectoryCacheEntry('skyline', { matches: [], blockedByCaptcha: false })
    const entry = await getDirectoryCacheEntry<{ blockedByCaptcha: boolean }>('skyline')
    expect(entry?.value.blockedByCaptcha).toBe(false)

    await recordReraCacheEvent('fresh_hit')
    await recordReraCacheEvent('fresh_hit')
    await recordReraCacheEvent('swr_hit')
    const stats = await getReraCacheStats(new Date().toISOString().slice(0, 10))
    expect(stats.fresh_hit).toBe(2)
    expect(stats.swr_hit).toBe(1)
  })

  it('client portal cache returns fresh entries, drops stale ones, and dedupes by RERA ID', () => {
    expect(normalizePortalLookupQuery(' p52100018529 ')).toBe('id:P52100018529')
    expect(normalizePortalLookupQuery('https://maharerait.maharashtra.gov.in/public/project/view/12345')).toBe(
      'view:12345',
    )

    const fresh = dossier()
    putPortalLookupCache('P52100018529', { source: 'maharera_public_api', project: fresh })
    expect(getPortalLookupCache('p52100018529')?.project?.reraId).toBe('P52100018529')
    expect(getPortalLookupCache('12345')?.project?.reraId).toBe('P52100018529')

    clearPortalLookupCache()
    const partialOld = dossier({
      fieldCompleteness: 'partial',
      lastSyncedAt: new Date(Date.now() - 31 * 60 * 1000).toISOString(),
    })
    putPortalLookupCache('P52100018529', { source: 'maharera_public_directory', project: partialOld })
    expect(getPortalLookupCache('P52100018529')).toBeNull()
  })
})
