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
        for (const key of keys) store.delete(key)
        return keys.length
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

const { searchReraDossiers, findPublishedProjectByReraId, checkRateLimit, captureException } =
  vi.hoisted(() => ({
    searchReraDossiers: vi.fn(),
    findPublishedProjectByReraId: vi.fn(),
    checkRateLimit: vi.fn(),
    captureException: vi.fn(),
  }))

vi.mock('@/lib/redis', () => ({ getRedis: () => state.redis }))
vi.mock('@sentry/nextjs', () => ({ captureException }))
vi.mock('@/services/rera-dossiers', () => ({
  searchReraDossiers,
  getReraDossier: vi.fn(),
  adminSaveReraDossier: vi.fn(),
  adminIngestReraCapture: vi.fn(),
}))
vi.mock('@/services/projects', () => ({ findPublishedProjectByReraId }))
vi.mock('@/lib/rate-limit', () => ({
  publicReadLimiter: {},
  reraLookupLimiter: {},
  checkRateLimit,
  getClientIp: () => '127.0.0.1',
}))

import { GET as lookupGet } from '@/app/api/lookup/route'
import { setCachedLookupError, setLookupCacheEntry } from '@/lib/rera/rera-cache'

function project(): ReraProjectDossier {
  return {
    reraId: 'P52100018529',
    mahareraViewId: 18529,
    name: 'Cached Heights',
    status: 'Active',
    mahareraCurrentStatus: 'Certificate Signed',
    projectType: 'Residential',
    builderBrand: 'Cached Developers',
    promoterRawName: 'Cached Developers LLP',
    promoterOrgType: 'LLP',
    officialMahaReraUrl: 'https://maharerait.maharashtra.gov.in/public/project/view/18529',
    lastSyncedAt: new Date().toISOString(),
    fieldCompleteness: 'full',
    registrationDate: '2022-01-01',
    originalCompletionDate: '2026-12-31',
    revisedCompletionDate: '2026-12-31',
    totalBuildings: 1,
    totalUnits: 100,
    soldUnits: 60,
    trackingTier: 'weekly',
    address: { locality: 'Baner', village: 'Baner', taluka: 'Haveli', district: 'Pune', pincode: '411045' },
    land: { ulbType: 'PMC', landAreaSqm: 2000, totalPermissibleFsiSqm: 5000, proposedBuiltUpAreaSqm: 4800 },
    constructionProgress: [],
    sales: [],
    parking: [],
    financials: {
      buildingCosts: [],
      developmentCost: { estimatedCostInr: 0, costIncurredInr: 0, workDonePct: 0, balanceCostInr: 0 },
      engineerName: '',
      designatedBank: { bankName: '', branchName: '', bankAddress: '' },
      encumbrances: [],
    },
    documents: [],
    complaints: [],
    litigations: [],
    professionals: [],
    sroMemberships: [],
    changelog: [],
  } as unknown as ReraProjectDossier
}

describe('GET /api/lookup Redis cache shortcut', () => {
  beforeEach(() => {
    state.reset()
    vi.clearAllMocks()
    searchReraDossiers.mockResolvedValue([])
    findPublishedProjectByReraId.mockResolvedValue(null)
    checkRateLimit.mockResolvedValue({ limited: true, retryAfter: 30 })
  })

  it('serves a fresh cached dossier without rate limiting or upstream calls', async () => {
    await setLookupCacheEntry(
      'id:P52100018529',
      {
        source: 'maharera_public_api',
        project: project(),
        matches: [{ reraId: 'P52100018529', name: 'Cached Heights', promoter: 'Cached Developers LLP', district: 'Pune' }],
        endpointCount: 30,
      },
      false,
    )

    const res = await lookupGet(new Request('http://localhost:3000/api/lookup?q=P52100018529'))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.source).toBe('maharera_public_api')
    expect(body.project.reraId).toBe('P52100018529')
    expect(checkRateLimit).not.toHaveBeenCalled()
  })

  it('serves a brief cached not_found error without rate limiting', async () => {
    await setCachedLookupError('id:P52100099999', 'not_found', 'No MahaRERA project found')

    const res = await lookupGet(new Request('http://localhost:3000/api/lookup?q=P52100099999'))
    expect(res.status).toBe(404)
    const body = await res.json()
    expect(body.error).toBe('not_found')
    expect(checkRateLimit).not.toHaveBeenCalled()
  })
})
