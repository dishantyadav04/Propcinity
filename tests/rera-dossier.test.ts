import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import {
  CaptureEnvelopeSchema,
  averageConstructionPct,
  captureToDossier,
  daysSinceSync,
  isReraStale,
  normalizeReraId,
} from '@/lib/rera/capture-format'
import { changesToEvents, diffDossiers, mergeChangelogEvents } from '@/lib/rera/snapshot-diff'
import {
  PARTIAL_SNAPSHOT_TTL_MS,
  SNAPSHOT_TTL_MS,
  isSnapshotFresh,
  snapshotTtlMs,
} from '@/lib/rera/snapshot-freshness'
import type { ReraProjectDossier } from '@/lib/rera/types'

const {
  isAdminAuthenticated,
  adminSaveReraDossier,
  invalidateCache,
  logAdminAction,
  captureException,
  lookupMahaReraPublic,
  lookupComplaintCount,
  fetchMahaReraProject,
} = vi.hoisted(() => ({
  isAdminAuthenticated: vi.fn(),
  adminSaveReraDossier: vi.fn(),
  invalidateCache: vi.fn(),
  logAdminAction: vi.fn(),
  captureException: vi.fn(),
  lookupMahaReraPublic: vi.fn(),
  lookupComplaintCount: vi.fn(),
  fetchMahaReraProject: vi.fn(),
}))

vi.mock('@sentry/nextjs', () => ({ captureException }))
vi.mock('@/lib/admin-auth', () => ({ isAdminAuthenticated }))
vi.mock('@/services/rera-dossiers', () => ({ adminSaveReraDossier }))
vi.mock('@/lib/server-cache', () => ({ invalidateCache }))
vi.mock('@/lib/admin-audit-server', () => ({ logAdminAction }))
vi.mock('@/lib/rera/maharera-any', () => ({ fetchMahaReraProject }))
vi.mock('@/lib/rera/maharera-lookup', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/rera/maharera-lookup')>()
  return {
    ...actual,
    lookupMahaReraPublic,
    lookupComplaintCount,
  }
})

import { POST as fetchPost } from '@/app/api/admin/rera/fetch/route'

function makeEnvelope(overrides: Record<string, unknown> = {}) {
  return {
    reraId: 'P52100045678',
    capturedAt: '2026-12-19T10:00:00.000Z',
    source: 'manual-capture' as const,
    mahareraViewId: 123456,
    rawPayload: {
      getProjectGeneralDetailsByProjectId: {
        projectName: 'Skyline Residency Phase 1',
        projectStatus: 'Active',
        projectType: 'Residential',
        dateOfRegistration: '2023-04-01',
        proposedDateOfCompletion: '2026-12-31',
        revisedProposedDateOfCompletion: '2027-06-30',
        promoterName: 'Skyline Builders LLP',
        district: 'Pune',
        taluka: 'Haveli',
        pincode: '411045',
      },
      getBuildingWingUnitSummary: [
        {
          buildingName: 'Tower A',
          wingName: 'A',
          proposedFloors: 20,
          sanctionedFloors: 20,
          habitableFloors: 18,
          residentialUnits: 120,
          nonResidentialUnits: 0,
          totalUnits: 120,
          soldUnits: 90,
          unsoldUnits: 30,
        },
      ],
    },
    ...overrides,
  }
}

describe('RERA capture normalization & freshness', () => {
  it('validates and normalizes a MahaRERA capture envelope into a weekly dossier', () => {
    const parsed = CaptureEnvelopeSchema.parse(makeEnvelope({ reraId: ' p52100045678 ' }))
    expect(parsed.reraId).toBe('P52100045678')

    const dossier = captureToDossier(parsed)
    expect(dossier.reraId).toBe('P52100045678')
    expect(dossier.name).toBe('Skyline Residency Phase 1')
    expect(dossier.isSampleData).toBe(false)
    expect(dossier.trackingTier).toBe('weekly')
    expect(dossier.lastSyncedAt).toBe('2026-12-19T10:00:00.000Z')
    expect(dossier.officialMahaReraUrl).toContain('/123456')
  })

  it('normalizes valid RERA IDs and rejects invalid ones', () => {
    expect(normalizeReraId(' p52100001234 ')).toBe('P52100001234')
    expect(normalizeReraId('bad id!')).toBeNull()
    expect(normalizeReraId('P1')).toBeNull()
  })

  it('tracks 7-day weekly refresh freshness accurately', () => {
    const now = new Date('2026-12-19T12:00:00.000Z')
    expect(isReraStale('2026-12-15T12:00:00.000Z', now, 7)).toBe(false)
    expect(daysSinceSync('2026-12-15T12:00:00.000Z', now)).toBe(4)

    expect(isReraStale('2026-12-10T12:00:00.000Z', now, 7)).toBe(true)
    expect(daysSinceSync('2026-12-10T12:00:00.000Z', now)).toBe(9)

    expect(isReraStale(null, now, 7)).toBe(true)
    expect(daysSinceSync(null, now)).toBeNull()
  })

  it('uses a short freshness TTL for partial directory-only snapshots', () => {
    const now = Date.parse('2026-12-19T12:00:00.000Z')
    const synced = '2026-12-19T11:40:00.000Z' // 20 minutes old
    expect(snapshotTtlMs('full')).toBe(SNAPSHOT_TTL_MS)
    expect(snapshotTtlMs('partial')).toBe(PARTIAL_SNAPSHOT_TTL_MS)
    expect(isSnapshotFresh(synced, now, 'full')).toBe(true)
    expect(isSnapshotFresh(synced, now, 'partial')).toBe(true)
    expect(isSnapshotFresh(synced, now + 20 * 60 * 1000, 'partial')).toBe(false)
    expect(isSnapshotFresh(synced, now + 20 * 60 * 1000, 'full')).toBe(true)
  })

  it('computes average construction percentage cleanly', () => {
    const dossier = captureToDossier(CaptureEnvelopeSchema.parse(makeEnvelope()))
    expect(averageConstructionPct(dossier)).toBeNull()

    dossier.constructionProgress = [
      {
        buildingName: 'Tower A',
        wingName: 'A',
        overallMilestonePct: 40,
        architectName: 'Arch A',
        architectCoaNo: 'CA/2010/1',
        activities: [],
      },
      {
        buildingName: 'Tower B',
        wingName: 'B',
        overallMilestonePct: 80,
        architectName: 'Arch A',
        architectCoaNo: 'CA/2010/1',
        activities: [],
      },
    ]
    expect(averageConstructionPct(dossier)).toBe(60)
  })
})

describe('RERA weekly snapshot diff engine', () => {
  it('ranks critical status & possession slips ahead of construction updates and deduplicates events', () => {
    const base: ReraProjectDossier = captureToDossier(CaptureEnvelopeSchema.parse(makeEnvelope()))
    base.revisedCompletionDate = '2027-06-30'
    base.constructionProgress = [
      {
        buildingName: 'Tower A',
        wingName: 'A',
        overallMilestonePct: 45,
        architectName: 'Arch',
        architectCoaNo: '',
        activities: [],
      },
    ]

    const next: ReraProjectDossier = structuredClone(base)
    next.status = 'Under Abeyance'
    next.revisedCompletionDate = '2028-06-30'
    next.constructionProgress[0].overallMilestonePct = 55
    next.complaints = [
      {
        id: 'cmp-1',
        complaintNo: 'CC0050000001',
        complaintType: 'Regular',
        complainantRole: 'Buyer',
        complainantLabel: 'Buyer',
        respondentLabel: 'Promoter',
        filingDate: '2026-12-18',
        status: 'Pending',
        isEscalated: false,
      },
    ]

    const changes = diffDossiers(base, next)
    expect(changes.map((c) => c.kind)).toEqual([
      'status_changed',
      'possession_date_revised',
      'complaint_filed',
      'construction_progress',
    ])
    expect(changes[0].severity).toBe('critical')
    expect(changes[1].severity).toBe('critical')

    const events = changesToEvents(changes, base.reraId, '2026-12-19T10:00:00.000Z')
    const merged = mergeChangelogEvents(events, events)
    expect(merged).toHaveLength(events.length)
  })
})

describe('POST /api/admin/rera/fetch', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    isAdminAuthenticated.mockResolvedValue(true)
    invalidateCache.mockResolvedValue(undefined)
    logAdminAction.mockResolvedValue(undefined)
    fetchMahaReraProject.mockRejectedValue(new Error('offline'))
  })

  it('rejects unauthenticated fetch requests with 401', async () => {
    isAdminAuthenticated.mockResolvedValue(false)
    const req = new NextRequest('http://localhost/api/admin/rera/fetch', {
      method: 'POST',
      body: JSON.stringify({ reraId: 'P52100045678' }),
    })
    const res = await fetchPost(req)
    expect(res.status).toBe(401)
  })

  it('stops cleanly with 503 captcha_required when MahaRERA returns a CAPTCHA gate', async () => {
    lookupMahaReraPublic.mockResolvedValue({ matches: [], blockedByCaptcha: true })
    const req = new NextRequest('http://localhost/api/admin/rera/fetch', {
      method: 'POST',
      body: JSON.stringify({ reraId: 'P52100045678' }),
    })
    const res = await fetchPost(req)
    expect(res.status).toBe(503)
    const body = await res.json()
    expect(body.error).toBe('captcha_required')
    expect(adminSaveReraDossier).not.toHaveBeenCalled()
  })

  it('fetches from MahaRERA public directory, saves to Supabase, busts cache, and logs audit', async () => {
    lookupMahaReraPublic.mockResolvedValue({
      blockedByCaptcha: false,
      matches: [
        {
          reraId: 'P52100045678',
          viewId: 999111,
          name: 'Skyline Residency',
          promoter: 'Skyline Builders',
          taluka: 'Haveli',
          state: 'MAHARASHTRA',
          district: 'Pune',
          pincode: '411045',
          lastModified: '2026-12-18',
          hasCertificate: true,
          hasExtensionCertificate: false,
          mahacritiUrl: 'https://maharerait.maharashtra.gov.in/public/project/view/999111',
        },
      ],
    })
    lookupComplaintCount.mockResolvedValue(2)
    adminSaveReraDossier.mockResolvedValue({
      reraId: 'P52100045678',
      projectName: 'Skyline Residency',
      status: 'promoted',
      changesCount: 1,
      snapshotCount: 1,
      capturedAt: '2026-12-19T12:00:00.000Z',
    })

    const req = new NextRequest('http://localhost/api/admin/rera/fetch', {
      method: 'POST',
      body: JSON.stringify({ reraId: 'p52100045678' }),
    })
    const res = await fetchPost(req)
    expect(res.status).toBe(200)
    expect(adminSaveReraDossier).toHaveBeenCalledTimes(1)
    expect(invalidateCache).toHaveBeenCalledWith('rera:dossier:P52100045678')
    expect(logAdminAction).toHaveBeenCalledWith(
      req,
      expect.objectContaining({
        action: 'rera_dossier.fetched',
        entityType: 'rera_dossier',
        entityId: 'P52100045678',
      }),
    )
  })

  it('prefers the full MahaRERA public API fetch when a view ID is resolved', async () => {
    lookupMahaReraPublic.mockResolvedValue({
      blockedByCaptcha: false,
      matches: [
        {
          reraId: 'P52100045678',
          viewId: 999111,
          name: 'Skyline Residency',
          promoter: 'Skyline Builders',
          taluka: 'Haveli',
          state: 'MAHARASHTRA',
          district: 'Pune',
          pincode: '411045',
          lastModified: '2026-12-18',
          hasCertificate: true,
          hasExtensionCertificate: false,
          mahacritiUrl: 'https://maharerait.maharashtra.gov.in/public/project/view/999111',
        },
      ],
    })
    const dossier = captureToDossier(
      CaptureEnvelopeSchema.parse(makeEnvelope({ reraId: 'P52100045678' })),
    )
    const envelope = makeEnvelope({
      reraId: 'P52100045678',
      capturedAt: '2026-12-20T09:00:00.000Z',
    })
    fetchMahaReraProject.mockResolvedValue({
      reraId: 'P52100045678',
      viewId: 999111,
      dossier,
      envelope,
      rawPayload: {},
      endpointCount: 30,
      plannedCount: 31,
      failed: [],
    })
    adminSaveReraDossier.mockResolvedValue({
      reraId: 'P52100045678',
      projectName: 'Skyline Residency',
      status: 'promoted',
      changesCount: 0,
      snapshotCount: 1,
      capturedAt: '2026-12-20T09:00:00.000Z',
    })

    const req = new NextRequest('http://localhost/api/admin/rera/fetch', {
      method: 'POST',
      body: JSON.stringify({ reraId: 'p52100045678' }),
    })
    const res = await fetchPost(req)
    expect(res.status).toBe(200)
    expect(fetchMahaReraProject).toHaveBeenCalledWith({ viewId: 999111, reraIdHint: 'P52100045678' })
    expect(adminSaveReraDossier).toHaveBeenCalledWith(
      dossier,
      expect.objectContaining({
        capturedAt: '2026-12-20T09:00:00.000Z',
        rawEnvelope: envelope,
      }),
    )
  })
})
