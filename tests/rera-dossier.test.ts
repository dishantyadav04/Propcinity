import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
import type { ReraProjectDossier } from '@/lib/rera/types'

const {
  isAdminAuthenticated,
  adminIngestReraCapture,
  invalidateCache,
  logAdminAction,
  captureException,
} = vi.hoisted(() => ({
  isAdminAuthenticated: vi.fn(),
  adminIngestReraCapture: vi.fn(),
  invalidateCache: vi.fn(),
  logAdminAction: vi.fn(),
  captureException: vi.fn(),
}))

vi.mock('@sentry/nextjs', () => ({ captureException }))
vi.mock('@/lib/admin-auth', () => ({ isAdminAuthenticated }))
vi.mock('@/services/rera-dossiers', () => ({ adminIngestReraCapture }))
vi.mock('@/lib/server-cache', () => ({ invalidateCache }))
vi.mock('@/lib/admin-audit-server', () => ({ logAdminAction }))

import { POST as ingestPost } from '@/app/api/admin/rera/ingest/route'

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

describe('POST /api/admin/rera/ingest', () => {
  const originalToken = process.env.RERA_INGEST_TOKEN

  beforeEach(() => {
    vi.clearAllMocks()
    isAdminAuthenticated.mockResolvedValue(false)
    invalidateCache.mockResolvedValue(undefined)
    logAdminAction.mockResolvedValue(undefined)
    process.env.RERA_INGEST_TOKEN = 'test-weekly-rera-token-123'
  })

  afterEach(() => {
    if (originalToken === undefined) {
      delete process.env.RERA_INGEST_TOKEN
    } else {
      process.env.RERA_INGEST_TOKEN = originalToken
    }
  })

  it('rejects unauthenticated requests with 401', async () => {
    const req = new NextRequest('http://localhost/api/admin/rera/ingest', {
      method: 'POST',
      body: JSON.stringify(makeEnvelope()),
    })
    const res = await ingestPost(req)
    expect(res.status).toBe(401)
  })

  it('returns 400 on invalid capture envelope', async () => {
    isAdminAuthenticated.mockResolvedValue(true)
    const req = new NextRequest('http://localhost/api/admin/rera/ingest', {
      method: 'POST',
      body: JSON.stringify({ reraId: 'BAD!', capturedAt: 'not-a-date' }),
    })
    const res = await ingestPost(req)
    expect(res.status).toBe(400)
    expect(adminIngestReraCapture).not.toHaveBeenCalled()
  })

  it('accepts admin session upload, busts RERA cache, and writes audit log', async () => {
    isAdminAuthenticated.mockResolvedValue(true)
    adminIngestReraCapture.mockResolvedValue({
      reraId: 'P52100045678',
      projectName: 'Skyline Residency Phase 1',
      status: 'promoted',
      changesCount: 2,
      snapshotCount: 3,
      capturedAt: '2026-12-19T10:00:00.000Z',
    })

    const req = new NextRequest('http://localhost/api/admin/rera/ingest', {
      method: 'POST',
      body: JSON.stringify(makeEnvelope()),
    })
    const res = await ingestPost(req)
    expect(res.status).toBe(201)
    expect(invalidateCache).toHaveBeenCalledWith('rera:dossiers:list')
    expect(invalidateCache).toHaveBeenCalledWith('rera:dossier:P52100045678')
    expect(logAdminAction).toHaveBeenCalledWith(
      req,
      expect.objectContaining({
        action: 'rera_dossier.ingested',
        entityType: 'rera_dossier',
        entityId: 'P52100045678',
      }),
    )
  })

  it('accepts weekly CLI upload with RERA_INGEST_TOKEN bearer header and returns 200 for archived_older', async () => {
    adminIngestReraCapture.mockResolvedValue({
      reraId: 'P52100045678',
      projectName: 'Skyline Residency Phase 1',
      status: 'archived_older',
      changesCount: 0,
      snapshotCount: 4,
      capturedAt: '2026-12-01T10:00:00.000Z',
    })

    const req = new NextRequest('http://localhost/api/admin/rera/ingest', {
      method: 'POST',
      headers: { Authorization: 'Bearer test-weekly-rera-token-123' },
      body: JSON.stringify(makeEnvelope({ capturedAt: '2026-12-01T10:00:00.000Z' })),
    })
    const res = await ingestPost(req)
    expect(res.status).toBe(200)
    expect(isAdminAuthenticated).not.toHaveBeenCalled()
    expect(invalidateCache).toHaveBeenCalledWith('rera:dossier:P52100045678')
  })
})
