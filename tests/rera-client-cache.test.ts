import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import {
  _resetReraClientCacheForTests,
  fetchAndCacheLiveReraDossier,
  getCachedReraDossier,
  getCachedReraDossiers,
  setCachedReraDossier,
} from '@/lib/rera-client-cache'
import { extractProjectReraIds } from '@/lib/rera/auto-prewarm'
import { extractReraIdsFromString, normalizeReraId } from '@/lib/rera/capture-format'
import {
  isSnapshotFresh,
  isWebsiteProjectReraFresh,
  SNAPSHOT_TTL_HOURS,
  WEBSITE_PROJECT_RERA_TTL_HOURS,
} from '@/lib/rera/snapshot-freshness'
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

  it('fetches once via /api/lookup, deduplicates concurrent calls, and supports refresh=1', async () => {
    const d1 = mockDossier('P52100077322', 'VTP Monarque')
    const d2 = mockDossier('P52100077322', 'VTP Monarque Updated')
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ project: d1 }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ project: d2 }) })
    vi.stubGlobal('fetch', fetchMock)

    const [a, b] = await Promise.all([
      fetchAndCacheLiveReraDossier('P52100077322'),
      fetchAndCacheLiveReraDossier('p52100077322'),
    ])
    expect(a.reraId).toBe('P52100077322')
    expect(b.reraId).toBe('P52100077322')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // Subsequent normal call hits webapp client cache with zero network requests
    const c = await fetchAndCacheLiveReraDossier('P52100077322')
    expect(c.name).toBe('VTP Monarque')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // Explicit 1-day refresh bypasses client cache and calls &refresh=1
    const refreshed = await fetchAndCacheLiveReraDossier('P52100077322', { refresh: true })
    expect(refreshed.name).toBe('VTP Monarque Updated')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(String(fetchMock.mock.calls[1][0])).toContain('&refresh=1')
  })
})

describe('RERA ID extraction & normalization', () => {
  it('extracts multiple or formatted RERA IDs from free-form strings', () => {
    expect(extractReraIdsFromString('P52100077322, P52100018788')).toEqual([
      'P52100077322',
      'P52100018788',
    ])
    expect(extractReraIdsFromString('Phase 1: P52100077322 (Active)')).toEqual(['P52100077322'])
    expect(normalizeReraId('MahaRERA - P52100077322')).toBe('P52100077322')
    expect(extractReraIdsFromString('P521-0007-7322')).toEqual(['P52100077322'])
  })

  it('extracts unique normalized RERA IDs from primary and phase registrations', () => {
    const ids = extractProjectReraIds({
      rera_id: 'Phase 1: p52100077322',
      rera_registrations: [
        { reraId: 'P52100077322' },
        { reraId: 'P52100045678' },
        { reraId: '' },
      ],
    })
    expect(ids).toEqual(['P52100077322', 'P52100045678'])
  })
})

describe('Website 1-day vs Extension 6-hour freshness policy', () => {
  it('treats 12h old full dossier as fresh for website property pages but stale for 6h lookup', () => {
    const now = Date.parse('2026-12-30T12:00:00.000Z')
    const twelveHoursAgo = new Date(now - 12 * 60 * 60 * 1000).toISOString()
    const twentyFiveHoursAgo = new Date(now - 25 * 60 * 60 * 1000).toISOString()

    expect(SNAPSHOT_TTL_HOURS).toBe(6)
    expect(WEBSITE_PROJECT_RERA_TTL_HOURS).toBe(24)

    expect(isSnapshotFresh(twelveHoursAgo, now, 'full')).toBe(false)
    expect(isWebsiteProjectReraFresh(twelveHoursAgo, now, 'full')).toBe(true)
    expect(isWebsiteProjectReraFresh(twentyFiveHoursAgo, now, 'full')).toBe(false)
  })
})

describe('Chrome extension loading skeleton screens', () => {
  const extDir = path.resolve(process.cwd(), 'extensions', 'propcinity-rera-dossier')

  it('renders shimmer skeleton loaders in both the floating widget and popup', () => {
    const contentJs = fs.readFileSync(path.join(extDir, 'content.js'), 'utf8')
    const popupHtml = fs.readFileSync(path.join(extDir, 'popup.html'), 'utf8')
    const popupJs = fs.readFileSync(path.join(extDir, 'popup.js'), 'utf8')

    expect(contentJs).toContain('pc-skel')
    expect(contentJs).toContain('pc-shimmer')
    expect(popupHtml).toContain('skel-shimmer')
    expect(popupJs).toContain('renderLoadingSkeleton')
  })
})
