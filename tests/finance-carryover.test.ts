import { beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import type { Project } from '@/types/project'
import type { UserIntent } from '@/types/user'
import {
  DEFAULT_FINANCE,
  clearFinance,
  normalizeFinance,
  readFinance,
  readFinanceSyncOptIn,
  writeFinance,
  writeFinanceSyncOptIn,
  type StoredFinance,
} from '@/lib/finance-profile'
import {
  buildGeneralFinanceSnapshot,
  financeSnapshotSchema,
} from '@/lib/finance-snapshot-schema'
import { scoreProjectCatalog, scoreProperty, selectTargetUnit } from '@/lib/property-score'
import { rankProjectsUnified } from '@/lib/dashboard-list'
import { financeRowsFor } from '@/lib/compare-finance'
import { evaluateProjectFit } from '@/lib/fit-checks'
import { deriveDefaultLoanAmount } from '@/lib/loans-helpers'

// ── Mock Supabase browser client for cloud-sync finance tests ────────────────
const mockUpsert = vi.fn()
const mockDeleteEq = vi.fn()
const mockMaybeSingle = vi.fn()
const mockGetSession = vi.fn()

vi.mock('@/lib/supabase', () => ({
  createClient: () => ({
    auth: {
      getSession: mockGetSession,
    },
    from: (table: string) => {
      if (table === 'user_finance_profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: mockMaybeSingle,
            }),
          }),
          upsert: mockUpsert,
          delete: () => ({
            eq: mockDeleteEq,
          }),
        }
      }
      return {
        select: () => ({ eq: () => ({ maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }) }) }),
        upsert: vi.fn().mockResolvedValue({ error: null }),
      }
    },
  }),
}))

// ── Minimal in-memory localStorage mock for Node test environment ────────────
function installLocalStorageMock() {
  const store = new Map<string, string>()
  const fakeWindow = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v) },
      removeItem: (k: string) => { store.delete(k) },
      clear: () => { store.clear() },
    },
    dispatchEvent: () => true,
  }
  vi.stubGlobal('window', fakeWindow)
  vi.stubGlobal('localStorage', fakeWindow.localStorage)
  return store
}

const SAMPLE_FINANCE: StoredFinance = {
  ...DEFAULT_FINANCE,
  monthlyIncome: 200_000,
  coApplicantIncome: 50_000,
  existingEmis: 15_000,
  age: 32,
  employment: 'salaried',
  savings: 3_000_000,
  creditBand: 'excellent',
  ratePct: 8.5,
  tenureYears: 20,
  updatedAt: '2026-12-27T10:00:00.000Z',
}

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'p-sync-1',
    slug: 'sample-wakad',
    name: 'Sample Wakad',
    builderName: 'Sample Builders',
    city: 'Pune',
    location: 'Wakad',
    constructionStatus: 'under_construction',
    possessionDate: '2028-06-01',
    reraStatus: 'registered',
    litigation: false,
    unitConfigs: [
      { id: 'u-2bhk', type: '2 BHK', area: 850, price: 8_500_000, priceIsPlus: false, pricePerSqFt: 10_000 },
      { id: 'u-3bhk', type: '3 BHK', area: 1200, price: 12_000_000, priceIsPlus: false, pricePerSqFt: 10_000 },
    ],
    images: [],
    amenities: [],
    pros: [],
    cons: [],
    ...overrides,
  } as Project
}

function makeIntent(overrides: Partial<UserIntent> = {}): UserIntent {
  return {
    city: 'Pune',
    subLocations: ['Wakad'],
    bhkType: ['3BHK'],
    budget: { min: 9_000_000, max: 13_000_000, isOpenMax: false },
    timeline: '1_to_2_years',
    propertyType: ['apartment'],
    preferences: [],
    ...overrides,
  } as UserIntent
}

describe('finance profile opt-in cloud sync', () => {
  beforeEach(() => {
    installLocalStorageMock()
    vi.clearAllMocks()
    mockGetSession.mockResolvedValue({ data: { session: { user: { id: 'user-123' } } } })
    mockUpsert.mockResolvedValue({ error: null })
    mockDeleteEq.mockResolvedValue({ error: null })
    mockMaybeSingle.mockResolvedValue({ data: null, error: null })
  })

  it('never uploads finance details to the server when opt-in is unchecked', async () => {
    const { pushFinance, reconcileFinance } = await import('@/lib/cloud-sync')
    writeFinance(SAMPLE_FINANCE)
    expect(readFinanceSyncOptIn()).toBe(false)

    const pushed = await pushFinance(readFinance())
    expect(pushed).toBe(false)
    expect(mockUpsert).not.toHaveBeenCalled()

    const syncRes = await reconcileFinance()
    expect(syncRes).toBe('none')
    expect(mockUpsert).not.toHaveBeenCalled()
  })

  it('uploads when explicitly opted in and restores on sign-in after sign-out clears localStorage', async () => {
    const { pushFinance, reconcileFinance } = await import('@/lib/cloud-sync')
    writeFinance(SAMPLE_FINANCE)
    writeFinanceSyncOptIn(true)

    const pushed = await pushFinance(readFinance())
    expect(pushed).toBe(true)
    expect(mockUpsert).toHaveBeenCalledTimes(1)

    // Simulate sign-out clearing localStorage
    clearFinance()
    writeFinanceSyncOptIn(false)
    expect(readFinance().monthlyIncome).toBe(0)

    // Simulate returning user signing in: server returns their saved row
    mockMaybeSingle.mockResolvedValueOnce({
      data: {
        finance_data: SAMPLE_FINANCE,
        updated_at: SAMPLE_FINANCE.updatedAt,
      },
      error: null,
    })

    const syncRes = await reconcileFinance()
    expect(syncRes).toBe('adopted')
    expect(readFinanceSyncOptIn()).toBe(true)
    expect(readFinance().monthlyIncome).toBe(200_000)
    expect(readFinance().savings).toBe(3_000_000)
  })

  it('resolves conflicts by newest updatedAt timestamp', async () => {
    const { reconcileFinance } = await import('@/lib/cloud-sync')

    // Local is older than remote -> adopt remote
    writeFinance({ ...SAMPLE_FINANCE, monthlyIncome: 150_000, updatedAt: '2026-12-27T09:00:00.000Z' })
    writeFinanceSyncOptIn(true)
    mockMaybeSingle.mockResolvedValueOnce({
      data: {
        finance_data: { ...SAMPLE_FINANCE, monthlyIncome: 240_000, updatedAt: '2026-12-27T11:00:00.000Z' },
        updated_at: '2026-12-27T11:00:00.000Z',
      },
      error: null,
    })
    expect(await reconcileFinance()).toBe('adopted')
    expect(readFinance().monthlyIncome).toBe(240_000)

    // Local is newer than remote -> push local
    writeFinance({ ...SAMPLE_FINANCE, monthlyIncome: 280_000, updatedAt: '2026-12-27T12:00:00.000Z' })
    mockMaybeSingle.mockResolvedValueOnce({
      data: {
        finance_data: { ...SAMPLE_FINANCE, monthlyIncome: 240_000, updatedAt: '2026-12-27T11:00:00.000Z' },
        updated_at: '2026-12-27T11:00:00.000Z',
      },
      error: null,
    })
    expect(await reconcileFinance()).toBe('pushed')
    expect(mockUpsert).toHaveBeenCalled()
  })

  it('deletes the remote row when withdrawing consent', async () => {
    const { deleteRemoteFinance } = await import('@/lib/cloud-sync')
    const ok = await deleteRemoteFinance()
    expect(ok).toBe(true)
    expect(mockDeleteEq).toHaveBeenCalledWith('user_id', 'user-123')
  })
})

describe('user_finance_profiles RLS and account deletion migration', () => {
  const migrationSql = fs.readFileSync(
    path.join(process.cwd(), 'supabase/migrations/20261227140000_user_finance_profiles.sql'),
    'utf8',
  )

  it('enables RLS and restricts all CRUD policies strictly to the authenticated owner', () => {
    expect(migrationSql).toMatch(/alter table public\.user_finance_profiles enable row level security/i)
    expect(migrationSql).toMatch(/revoke all on public\.user_finance_profiles from anon/i)
    expect(migrationSql).toMatch(/for select\s+to authenticated\s+using\s*\(\(select auth\.uid\(\)\) = user_id\)/i)
    expect(migrationSql).toMatch(/for insert\s+to authenticated\s+with check\s*\(\(select auth\.uid\(\)\) = user_id\)/i)
    expect(migrationSql).toMatch(/for update\s+to authenticated\s+using\s*\(\(select auth\.uid\(\)\) = user_id\)/i)
    expect(migrationSql).toMatch(/for delete\s+to authenticated\s+using\s*\(\(select auth\.uid\(\)\) = user_id\)/i)
  })

  it('deletes user_finance_profiles inside delete_user_data', () => {
    expect(migrationSql).toMatch(/delete from user_finance_profiles where user_id = target_user_id/i)
  })
})

describe('cold lead finance snapshot consent and privacy', () => {
  it('builds a coarse snapshot with no exact income, savings, or EMI fields and rejects exact fields', () => {
    const snapshot = buildGeneralFinanceSnapshot(SAMPLE_FINANCE, new Date('2026-12-27T10:00:00Z'))
    expect(financeSnapshotSchema.safeParse(snapshot).success).toBe(true)
    expect('monthlyIncome' in snapshot).toBe(false)
    expect('savings' in snapshot).toBe(false)
    expect('existingEmis' in snapshot).toBe(false)

    // Strict schema rejects any attempt to smuggle exact income/savings/EMIs
    expect(
      financeSnapshotSchema.safeParse({ ...snapshot, monthlyIncome: 200_000 }).success,
    ).toBe(false)
    expect(
      financeSnapshotSchema.safeParse({ ...snapshot, savings: 3_000_000 }).success,
    ).toBe(false)
    expect(
      financeSnapshotSchema.safeParse({ ...snapshot, existingEmis: 15_000 }).success,
    ).toBe(false)
  })

  it('cold lead route validates financeSnapshot with financeSnapshotSchema and requires explicit financeConsent', () => {
    const routeSrc = fs.readFileSync(
      path.join(process.cwd(), 'app/api/leads/cold/route.ts'),
      'utf8',
    )
    expect(routeSrc).toContain('financeSnapshotSchema')
    expect(routeSrc).toMatch(/financeSnapshot && financeConsent !== true/)
  })
})

describe('score, unit selection, and loan prefill consistency across screens', () => {
  it('produces identical scoreProperty output across Explore, Shortlist, and Project Detail for the same project', () => {
    const p1 = makeProject()
    const p2 = makeProject({ id: 'p-sync-2', slug: 'sample-baner', location: 'Baner' })
    const catalog = [p1, p2]
    const intent = makeIntent()
    const now = new Date('2026-12-27T00:00:00Z')

    const direct = scoreProperty(p1, { intent, finance: SAMPLE_FINANCE, allProjects: catalog, now })
    const { scoreMap } = scoreProjectCatalog(catalog, { intent, finance: SAMPLE_FINANCE, now })
    const ranked = rankProjectsUnified(catalog, { intent, finance: SAMPLE_FINANCE, now })

    expect(scoreMap.get(p1.id)).toBe(direct.totalScore)
    expect(ranked.find((r) => r.id === p1.id)?.percent).toBe(direct.totalScore)
  })

  it('uses fallback mode without scoring missing finances as zero', () => {
    const project = makeProject()
    const intent = makeIntent()
    const noFinance = scoreProperty(project, { intent, finance: null, allProjects: [project] })
    expect(noFinance.mode).toBe('personalized_brief')
    expect(noFinance.dataCoverage.hasFinance).toBe(false)
    expect(noFinance.totalScore).toBeGreaterThan(0)

    const fitNoFinance = evaluateProjectFit(project, intent, { finance: null })
    expect(fitNoFinance.hasFinance).toBe(false)
    expect(fitNoFinance.checks.some((c) => c.key === 'affordability')).toBe(false)

    const fitWithFinance = evaluateProjectFit(project, intent, { finance: SAMPLE_FINANCE })
    expect(fitWithFinance.hasFinance).toBe(true)
    expect(fitWithFinance.checks.some((c) => c.key === 'affordability')).toBe(true)
  })

  it('aligns Compare target unit with selectTargetUnit and carries project price to loan defaults', () => {
    const project = makeProject()
    const intent = makeIntent({ bhkType: ['3BHK'] })

    const target = selectTargetUnit(project, intent)
    const compareRow = financeRowsFor(project, SAMPLE_FINANCE, new Date('2026-12-27T00:00:00Z'), intent)
    expect(target?.id).toBe('u-3bhk')
    expect(compareRow.unit?.id).toBe('u-3bhk')

    // Opening a loan page from a 1.2 Cr project uses 75% LTV = 90L
    expect(deriveDefaultLoanAmount(normalizeFinance(null), false, 12_000_000)).toBe(9_000_000)
    // With finance profile ready and no project price, derives from profile instead of static 50L
    const profileLoan = deriveDefaultLoanAmount(SAMPLE_FINANCE, true, null)
    expect(profileLoan).toBeGreaterThan(5_000_000)
    // Guest with no finance and no project price falls back to 50L
    expect(deriveDefaultLoanAmount(normalizeFinance(null), false, null)).toBe(5_000_000)
  })
})
