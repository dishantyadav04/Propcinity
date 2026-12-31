import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const insertedRows: Record<string, unknown>[] = []
let existingLeadMatch: { id: string } | null = null
const likeCalls: Array<[string, string]> = []

vi.mock('next/server', async () => {
  const actual = await vi.importActual<typeof import('next/server')>('next/server')
  return { ...actual, after: vi.fn() }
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

vi.mock('@/lib/supabase-server', () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
  })),
  createAdminSupabaseClient: vi.fn(() => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          is: () => ({
            eq: () => ({
              gte: () => ({
                maybeSingle: async () => ({ data: existingLeadMatch, error: null }),
              }),
            }),
            like: (col: string, pattern: string) => {
              likeCalls.push([col, pattern])
              return {
                gte: () => ({
                  maybeSingle: async () => ({ data: existingLeadMatch, error: null }),
                }),
              }
            },
          }),
        }),
      }),
      insert: (row: Record<string, unknown>) => {
        if (table === 'leads') {
          insertedRows.push(row)
        }
        return {
          select: () => ({
            single: async () => ({ data: { id: table === 'leads' ? 'lead-1' : 'job-1' }, error: null }),
          }),
        }
      },
    }),
  })),
}))

describe('POST /api/leads/callback loans_advisor dedupe and loan fields', () => {
  beforeEach(() => {
    insertedRows.length = 0
    likeCalls.length = 0
    existingLeadMatch = null
  })

  it('deduplicates loans_advisor* sources via prefix match and returns 409 when recent lead exists', async () => {
    existingLeadMatch = { id: 'existing-1' }
    const { POST } = await import('@/app/api/leads/callback/route')
    const res = await POST(
      new NextRequest('http://localhost/api/leads/callback', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Riya Sharma',
          phone: '9876543210',
          triggerSource: 'loans_advisor_bank_123',
          requestedLoanAmount: 5_000_000,
          chosenBank: 'Alpha Bank',
        }),
      }),
    )
    expect(res.status).toBe(409)
    expect(likeCalls).toEqual([['trigger_source', 'loans_advisor%']])
    expect(insertedRows).toHaveLength(0)
  })

  it('saves requested_loan_amount and chosen_bank with loan callback leads', async () => {
    const { POST } = await import('@/app/api/leads/callback/route')
    const res = await POST(
      new NextRequest('http://localhost/api/leads/callback', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Riya Sharma',
          phone: '9876543210',
          triggerSource: 'loans_advisor_rail_abc',
          requestedLoanAmount: 7_500_000,
          bankProductId: '11111111-1111-4111-8111-111111111111',
          chosenBank: 'State Bank of India',
        }),
      }),
    )
    expect(res.status).toBe(200)
    expect(insertedRows).toHaveLength(1)
    expect(insertedRows[0].requested_loan_amount).toBe(7_500_000)
    expect(insertedRows[0].bank_product_id).toBe('11111111-1111-4111-8111-111111111111')
    expect(insertedRows[0].chosen_bank).toBe('State Bank of India')
  })
})
