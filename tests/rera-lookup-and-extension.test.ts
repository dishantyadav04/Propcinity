import { beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const {
  searchReraDossiers,
  findPublishedProjectByReraId,
  lookupFullProject,
  checkRateLimit,
  captureException,
} = vi.hoisted(() => ({
  searchReraDossiers: vi.fn(),
  findPublishedProjectByReraId: vi.fn(),
  lookupFullProject: vi.fn(),
  checkRateLimit: vi.fn(),
  captureException: vi.fn(),
}))

vi.mock('@sentry/nextjs', () => ({ captureException }))
vi.mock('@/services/rera-dossiers', () => ({ searchReraDossiers }))
vi.mock('@/services/projects', () => ({ findPublishedProjectByReraId }))
vi.mock('@/lib/rera/maharera-live', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/rera/maharera-live')>()
  return {
    ...actual,
    lookupFullProject,
  }
})
vi.mock('@/lib/rate-limit', () => ({
  publicReadLimiter: {},
  reraLookupLimiter: {},
  checkRateLimit,
  getClientIp: () => '127.0.0.1',
}))

import { GET as lookupGet } from '@/app/api/lookup/route'

describe('GET /api/lookup Propcinity project resolution', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    searchReraDossiers.mockResolvedValue([])
    checkRateLimit.mockResolvedValue({ limited: false })
  })

  it('rejects short queries with 400 invalid_query', async () => {
    const res = await lookupGet(new Request('http://localhost:3000/api/lookup?q=ab'))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('invalid_query')
  })

  it('returns propcinityProject when a published project matches the RERA ID', async () => {
    findPublishedProjectByReraId.mockResolvedValue({
      slug: 'veridian-greens-baner',
      name: 'Veridian Greens Phase 1',
      location: 'Baner, Pune',
      path: '/projects/veridian-greens-baner',
    })

    const res = await lookupGet(
      new Request('http://localhost:3000/api/lookup?q=P52100090101&view=summary'),
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.project.reraId).toBe('P52100090101')
    expect(body.propcinityProject).toEqual({
      slug: 'veridian-greens-baner',
      name: 'Veridian Greens Phase 1',
      location: 'Baner, Pune',
      path: '/projects/veridian-greens-baner',
    })
  })

  it('returns propcinityProject: null for an external live MahaRERA project not listed on Propcinity.in', async () => {
    findPublishedProjectByReraId.mockResolvedValue(null)
    lookupFullProject.mockResolvedValue({
      source: 'maharera_public_api',
      project: {
        reraId: 'P52100018529',
        mahareraViewId: 18529,
        name: 'External Heights',
        status: 'Active',
        mahareraCurrentStatus: 'Certificate Signed',
        projectType: 'Residential',
        builderBrand: 'External Developers',
        promoterRawName: 'External Developers LLP',
        promoterOrgType: 'LLP',
        officialMahaReraUrl: 'https://maharerait.maharashtra.gov.in/public/project/view/18529',
        lastSyncedAt: new Date().toISOString(),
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
      },
      matches: [{ reraId: 'P52100018529', name: 'External Heights', promoter: 'External Developers LLP', district: 'Pune' }],
      endpointCount: 30,
      plannedCount: 31,
      failedCount: 0,
    })

    const res = await lookupGet(
      new Request('http://localhost:3000/api/lookup?q=P52100018529&view=summary'),
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.source).toBe('maharera_public_api')
    expect(body.project.reraId).toBe('P52100018529')
    expect(body.propcinityProject).toBeNull()
  })
})

describe('Propcinity RERA Dossier Chrome extension integrity', () => {
  const extDir = path.resolve(process.cwd(), 'extensions', 'propcinity-rera-dossier')

  it('declares valid manifest, favicon-matched icons, and web-accessible brand assets', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'))
    expect(manifest.manifest_version).toBe(3)

    for (const rel of Object.values(manifest.icons as Record<string, string>)) {
      expect(fs.existsSync(path.join(extDir, rel)), `Missing icon ${rel}`).toBe(true)
    }

    const resources = (manifest.web_accessible_resources?.[0]?.resources ?? []) as string[]
    expect(resources).toEqual(
      expect.arrayContaining([
        'assets/logo.png',
        'assets/logo-light.png',
        'assets/favicon-mark.png',
        'assets/favicon-mark-light.png',
      ]),
    )
    for (const rel of resources) {
      expect(fs.existsSync(path.join(extDir, rel)), `Missing asset ${rel}`).toBe(true)
    }
  })

  it('routes Open / View Full to Propcinity project pages when available and /rera otherwise', () => {
    const bg = fs.readFileSync(path.join(extDir, 'background.js'), 'utf8')
    expect(bg).toContain('propcinityPath')
    expect(bg).toContain('#rera')
    expect(bg).toContain('/rera/${encodeURIComponent(reraId)}')
    expect(bg).not.toContain('/project/${reraId}')
  })

  it('aligns the extension cache TTL with the 6h server snapshot freshness', () => {
    const bg = fs.readFileSync(path.join(extDir, 'background.js'), 'utf8')
    expect(bg).toMatch(/CACHE_TTL_MS\s*=\s*6 \* 60 \* 60 \* 1000/)
    expect(bg).toContain('PARTIAL_CACHE_TTL_MS')
    expect(bg).toContain('pc_cache_v5:')
  })
})
