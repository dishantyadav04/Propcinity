import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  _resetReraClientCacheForTests,
  fetchAndCacheLiveReraDossier,
  getCachedReraDossier,
  getCachedReraDossiers,
  setCachedReraDossier,
} from '@/lib/rera-client-cache'
import { extractProjectReraIds } from '@/lib/rera/auto-prewarm'
import type { ReraProjectDossier } from '@/lib/rera/types'

function mockDossier(reraId: string, name = 'VTP Monarque'): ReraProjectDossier {
  return {
    reraId,
    name,
    fieldCompleteness: 'full',
  } as unknown as ReraProjectDossier
}

beforeEach(() => {
  _resetReraClientCacheForTests()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('lib/rera-client-cache', () => {
  it('stores and retrieves normalized RERA dossiers in memory cache', () => {
    const d = mockDossier('P52100077322')
    setCachedReraDossier('p52100077322', d)

    expect(getCachedReraDossier('P52100077322')?.name).toBe('VTP Monarque')
    expect(getCachedReraDossiers(['P52100077322', 'P52100099999'])).toEqual({
      P52100077322: d,
    })
  })

  it('fetches once via /api/lookup, deduplicates concurrent calls, and serves subsequent calls from cache', async () => {
    const d = mockDossier('P52100077322')
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ project: d }),
    }))
    vi.stubGlobal('fetch', fetchMock)

    const [a, b] = await Promise.all([
      fetchAndCacheLiveReraDossier('P52100077322'),
      fetchAndCacheLiveReraDossier('p52100077322'),
    ])
    expect(a.reraId).toBe('P52100077322')
    expect(b.reraId).toBe('P52100077322')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // Third call hits webapp client cache with zero network requests
    const c = await fetchAndCacheLiveReraDossier('P52100077322')
    expect(c.name).toBe('VTP Monarque')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('extractProjectReraIds', () => {
  it('extracts unique normalized RERA IDs from primary and phase registrations', () => {
    const ids = extractProjectReraIds({
      rera_id: 'p52100077322',
      rera_registrations: [
        { reraId: 'P52100077322' },
        { reraId: 'P52100045678' },
        { reraId: 'not-a-rera-id' },
      ],
    })
    expect(ids).toEqual(['P52100077322', 'P52100045678'])
  })
})
