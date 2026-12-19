import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_FINANCE } from '@/lib/finance-profile'
import { buildGeneralFinanceSnapshot, suggestLeadFinanceFields } from '@/lib/finance-snapshot-schema'

const insertedRows: Record<string, unknown>[] = []

vi.mock('next/server', async () => {
  const actual = await vi.importActual<typeof import('next/server')>('next/server')
  return {
    ...actual,
    after: vi.fn(),
  }
})

vi.mock('@/lib/rate-limit', () => ({
  leadsLimiter: null,
  getClientIp: () => '127.0.0.1',
  checkRateLimit: vi.fn(async () => ({ limited: false })),
}))

vi.mock('@/lib/resend', () => ({
  sendBuyerConfirmation: vi.fn(async () => {}),
  sendOpsAlert: vi.fn(async () => {}),
}))

vi.mock('@/services/projects', () => ({
  getProjectsByIds: vi.fn(async () => [{ id: '11111111-1111-4111-8111-111111111111', name: 'Demo Project' }]),
}))

vi.mock('posthog-node', () => ({
  PostHog: class {
    capture() {}
  },
}))

vi.mock('@/lib/supabase-server', () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
  })),
  createAdminSupabaseClient: vi.fn(() => ({
    from: (table: string) => {
      if (table === 'leads') {
        return {
          select: () => ({
            eq: () => ({
              is: () => ({
                eq: () => ({
                  gte: () => ({
                    maybeSingle: async () => ({ data: null, error: null }),
                  }),
                }),
              }),
            }),
          }),
          insert: (row: Record<string, unknown>) => {
            insertedRows.push(row)
            return {
              select: () => ({
                single: async () => ({ data: { id: 'lead-1' }, error: null }),
              }),
            }
          },
        }
      }
      return {}
    },
  })),
}))

const validSnapshot = {
  verdict: 'ready' as const,
  eligibleLoan: 4_800_000,
  cashNeeded: 2_100_000,
  emiToIncomeBand: '<=30%' as const,
  employment: 'salaried' as const,
  creditBand: 'good' as const,
  ratePct: 8.5,
  tenureYears: 20,
  computedAt: '2026-12-13T00:00:00.000Z',
}

const baseQualifyBody = {
  projectId: '11111111-1111-4111-8111-111111111111',
  name: 'Riya Sharma',
  phone: '9876543210',
  timeline: '3_6_months',
  budgetReady: 'yes_full',
  financeType: 'loan_not_applied',
  decisionMaker: 'myself',
  purpose: 'self_use',
}

const baseCallbackBody = {
  name: 'Riya Sharma',
  phone: '9876543210',
  triggerSource: 'loans_hub',
}

describe('lead finance snapshot consent enforcement', () => {
  beforeEach(() => {
    insertedRows.length = 0
  })

  it('rejects financeSnapshot without financeConsent on /api/leads/qualify', async () => {
    const { POST } = await import('@/app/api/leads/qualify/route')
    const res = await POST(
      new NextRequest('http://localhost/api/leads/qualify', {
        method: 'POST',
        body: JSON.stringify({ ...baseQualifyBody, financeSnapshot: validSnapshot }),
      }),
    )
    expect(res.status).toBe(400)
    expect(insertedRows).toHaveLength(0)
  })

  it('rejects extra private fields like monthlyIncome inside financeSnapshot (.strict)', async () => {
    const { POST } = await import('@/app/api/leads/qualify/route')
    const res = await POST(
      new NextRequest('http://localhost/api/leads/qualify', {
        method: 'POST',
        body: JSON.stringify({
          ...baseQualifyBody,
          financeConsent: true,
          financeSnapshot: { ...validSnapshot, monthlyIncome: 250000 },
        }),
      }),
    )
    expect(res.status).toBe(400)
    expect(insertedRows).toHaveLength(0)
  })

  it('stores finance_snapshot and finance_consent_at when consent is true on /api/leads/qualify', async () => {
    const { POST } = await import('@/app/api/leads/qualify/route')
    const res = await POST(
      new NextRequest('http://localhost/api/leads/qualify', {
        method: 'POST',
        body: JSON.stringify({
          ...baseQualifyBody,
          financeConsent: true,
          financeSnapshot: validSnapshot,
        }),
      }),
    )
    expect(res.status).toBe(200)
    expect(insertedRows).toHaveLength(1)
    expect(insertedRows[0].finance_snapshot).toEqual(validSnapshot)
    expect(typeof insertedRows[0].finance_consent_at).toBe('string')
  })

  it('enforces consent and stores snapshot on /api/leads/callback', async () => {
    const { POST } = await import('@/app/api/leads/callback/route')

    const missingConsent = await POST(
      new NextRequest('http://localhost/api/leads/callback', {
        method: 'POST',
        body: JSON.stringify({ ...baseCallbackBody, financeSnapshot: validSnapshot }),
      }),
    )
    expect(missingConsent.status).toBe(400)
    expect(insertedRows).toHaveLength(0)

    const withConsent = await POST(
      new NextRequest('http://localhost/api/leads/callback', {
        method: 'POST',
        body: JSON.stringify({
          ...baseCallbackBody,
          financeConsent: true,
          financeSnapshot: validSnapshot,
        }),
      }),
    )
    expect(withConsent.status).toBe(200)
    expect(insertedRows).toHaveLength(1)
    expect(insertedRows[0].finance_snapshot).toEqual(validSnapshot)
    expect(typeof insertedRows[0].finance_consent_at).toBe('string')
  })
})

describe('finance-snapshot-schema helpers', () => {
  it('buildGeneralFinanceSnapshot rounds to lakhs and omits exact income/savings/EMIs', () => {
    const snap = buildGeneralFinanceSnapshot(
      {
        ...DEFAULT_FINANCE,
        monthlyIncome: 187654,
        existingEmis: 12345,
        savings: 2345678,
        age: 32,
        creditBand: 'good',
      },
      new Date('2026-12-13T00:00:00Z'),
    )
    expect(snap.eligibleLoan % 100_000).toBe(0)
    expect(snap.cashNeeded % 100_000).toBe(0)
    expect(JSON.stringify(snap)).not.toMatch(/187654|12345|2345678/)
  })

  it('suggestLeadFinanceFields maps verdict and loan availability', () => {
    expect(suggestLeadFinanceFields({ verdict: 'ready', eligibleLoan: 5_000_000, surplus: 500_000 })).toEqual({
      financeType: 'loan_not_applied',
      budgetReady: 'yes_full',
    })
    expect(suggestLeadFinanceFields({ verdict: 'tight', eligibleLoan: 4_000_000, surplus: 100_000 })).toEqual({
      financeType: 'loan_not_applied',
      budgetReady: 'yes_partial',
    })
    expect(suggestLeadFinanceFields({ verdict: 'short', eligibleLoan: 0, surplus: -500_000 })).toEqual({
      financeType: 'unsure',
      budgetReady: 'no_still_planning',
    })
  })
})
