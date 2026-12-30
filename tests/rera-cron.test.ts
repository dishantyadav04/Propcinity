import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import type { ReraAdminRow } from '@/services/rera-dossiers'

const { adminListReraStatus, lookupFullProject, captureException } = vi.hoisted(() => ({
  adminListReraStatus: vi.fn(),
  lookupFullProject: vi.fn(),
  captureException: vi.fn(),
}))

vi.mock('@sentry/nextjs', () => ({ captureException }))
vi.mock('@/services/rera-dossiers', () => ({ adminListReraStatus }))
vi.mock('@/lib/rera/maharera-live', () => ({ lookupFullProject }))

import { refreshDueReraDossiers } from '@/lib/rera/cron-refresh'
import { GET as refreshReraGet } from '@/app/api/cron/refresh-rera/route'

function row(overrides: Partial<ReraAdminRow> & { reraId: string }): ReraAdminRow {
  return {
    projects: [],
    hasDossier: true,
    projectName: null,
    status: null,
    revisedCompletionDate: null,
    totalUnits: null,
    soldUnits: null,
    complaintsCount: 0,
    litigationsCount: 0,
    constructionPct: null,
    snapshotCount: 1,
    capturedAt: new Date().toISOString(),
    daysSinceSync: 0,
    isDueForRefresh: true,
    officialUrl: null,
    ...overrides,
  }
}

describe('RERA cron pre-warming', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    lookupFullProject.mockResolvedValue({
      source: 'maharera_public_api',
      project: { fieldCompleteness: 'full' },
      matches: [],
    })
  })

  it('prioritizes published-linked then oldest due dossiers and forces refresh', async () => {
    adminListReraStatus.mockResolvedValue({
      rows: [
        row({
          reraId: 'P52100000001',
          capturedAt: '2026-12-01T00:00:00.000Z',
          projects: [{ id: 'p1', slug: 'a', name: 'A', isPublished: false }],
        }),
        row({
          reraId: 'P52100000002',
          capturedAt: '2026-12-10T00:00:00.000Z',
          projects: [{ id: 'p2', slug: 'b', name: 'B', isPublished: true }],
        }),
        row({
          reraId: 'P52100000003',
          capturedAt: '2026-11-01T00:00:00.000Z',
          projects: [{ id: 'p3', slug: 'c', name: 'C', isPublished: true }],
        }),
        row({
          reraId: 'P52100000004',
          capturedAt: '2026-12-29T00:00:00.000Z',
          isDueForRefresh: false,
        }),
      ],
      summary: { totalTracked: 4, freshCount: 1, dueCount: 3, missingCount: 0 },
    })

    const summary = await refreshDueReraDossiers({ batchSize: 2 })
    expect(summary.due).toBe(3)
    expect(summary.attempted).toBe(2)
    expect(summary.succeeded).toBe(2)
    expect(lookupFullProject).toHaveBeenNthCalledWith(1, 'P52100000003', {
      refresh: true,
      force: true,
    })
    expect(lookupFullProject).toHaveBeenNthCalledWith(2, 'P52100000002', {
      refresh: true,
      force: true,
    })
    expect(lookupFullProject).not.toHaveBeenCalledWith('P52100000004', expect.anything())
  })

  it('requires the cron bearer secret', async () => {
    const previous = process.env.CRON_SECRET
    process.env.CRON_SECRET = 'test-cron-secret'
    try {
      const unauthorized = await refreshReraGet(
        new NextRequest('http://localhost/api/cron/refresh-rera'),
      )
      expect(unauthorized.status).toBe(401)

      adminListReraStatus.mockResolvedValue({
        rows: [],
        summary: { totalTracked: 0, freshCount: 0, dueCount: 0, missingCount: 0 },
      })
      const authorized = await refreshReraGet(
        new NextRequest('http://localhost/api/cron/refresh-rera', {
          headers: { authorization: 'Bearer test-cron-secret' },
        }),
      )
      expect(authorized.status).toBe(200)
      const body = await authorized.json()
      expect(body.due).toBe(0)
    } finally {
      if (previous === undefined) delete process.env.CRON_SECRET
      else process.env.CRON_SECRET = previous
    }
  })
})
