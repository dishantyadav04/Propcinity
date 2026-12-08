import { describe, expect, it, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const mockGetAdvisorSession = vi.fn()
const mockGetUser = vi.fn()
const mockServerFrom = vi.fn()
const mockAdminFrom = vi.fn()

vi.mock('@/lib/advisor-auth', () => ({
  getAdvisorSession: () => mockGetAdvisorSession(),
}))

vi.mock('@/lib/supabase-server', () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockServerFrom,
  })),
  createAdminSupabaseClient: vi.fn(() => ({
    from: mockAdminFrom,
  })),
}))

import { POST as postVerification } from '@/app/api/advisor/verification/[caseId]/route'
import { POST as postBook } from '@/app/api/cases/[id]/book/route'

const CASE_ID = '22222222-2222-4222-8222-222222222222'

const validVerificationBody = {
  project_id: 'baner-heights',
  status: 'green',
  findings: [
    {
      category: 'title',
      label: 'Title Search',
      status: 'green',
      summary: 'Clean 30-year chain of title verified.',
    },
  ],
  locality_flags: [],
  advocate_notes: 'Reviewed title, MahaRERA, and sanctioned CC. Clear to proceed.',
  sign_off: true,
}

describe('Phase 6 Verification Sign-Off & Server-Side Booking Gate', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns 403 Forbidden when a non-legal_reviewer attempts to sign off verification', async () => {
    for (const staffRole of ['advisor', 'senior_advisor', 'finance_consultant'] as const) {
      mockGetAdvisorSession.mockResolvedValue({
        userId: 'u-adv',
        advisorId: 'adv-1',
        name: 'General Advisor',
        staffRole,
      })

      const res = await postVerification(
        new NextRequest(`http://localhost/api/advisor/verification/${CASE_ID}`, {
          method: 'POST',
          body: JSON.stringify(validVerificationBody),
        }),
        { params: Promise.resolve({ caseId: CASE_ID }) },
      )

      expect(res.status).toBe(403)
    }
  })

  it('allows legal_reviewer to sign off verification and records signed_off_by + signed_off_at', async () => {
    mockGetAdvisorSession.mockResolvedValue({
      userId: 'u-legal',
      advisorId: 'adv-legal-1',
      name: 'Advocate Meera',
      staffRole: 'legal_reviewer',
    })

    let insertedPayload: Record<string, unknown> | undefined
    mockAdminFrom.mockImplementation((table: string) => {
      if (table === 'cases') {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: CASE_ID } }) }) }) }
      }
      if (table === 'verification_summaries') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: null }),
              }),
            }),
          }),
          insert: (payload: Record<string, unknown>) => {
            insertedPayload = payload
            return {
              select: () => ({
                single: async () => ({ data: { id: 'ver-1', ...payload }, error: null }),
              }),
            }
          },
        }
      }
      return { insert: async () => ({ error: null }) }
    })

    const res = await postVerification(
      new NextRequest(`http://localhost/api/advisor/verification/${CASE_ID}`, {
        method: 'POST',
        body: JSON.stringify(validVerificationBody),
      }),
      { params: Promise.resolve({ caseId: CASE_ID }) },
    )

    expect(res.status).toBe(200)
    expect(insertedPayload).toBeDefined()
    expect(insertedPayload).toMatchObject({
      case_id: CASE_ID,
      project_id: 'baner-heights',
      status: 'green',
      signed_off_by: 'adv-legal-1',
    })
    expect(typeof (insertedPayload as Record<string, unknown> | undefined)?.signed_off_at).toBe('string')
  })

  it('blocks booking with 409 when no signed-off verification summary exists', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'buyer-1' } } })
    mockServerFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { id: CASE_ID, buyer_id: 'buyer-1', stage: 'verification' } }),
        }),
      }),
    })
    mockAdminFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null }),
          }),
        }),
      }),
    })

    const res = await postBook(
      new NextRequest(`http://localhost/api/cases/${CASE_ID}/book`, {
        method: 'POST',
        body: JSON.stringify({ project_id: 'baner-heights' }),
      }),
      { params: Promise.resolve({ id: CASE_ID }) },
    )

    expect(res.status).toBe(409)
  })

  it('blocks booking with 409 when verification is red and not acknowledged by buyer', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'buyer-1' } } })
    mockServerFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { id: CASE_ID, buyer_id: 'buyer-1', stage: 'verification' } }),
        }),
      }),
    })
    mockAdminFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: 'ver-red',
                status: 'red',
                signed_off_at: '2026-12-10T10:00:00Z',
                buyer_acknowledged_at: null,
              },
            }),
          }),
        }),
      }),
    })

    const res = await postBook(
      new NextRequest(`http://localhost/api/cases/${CASE_ID}/book`, {
        method: 'POST',
        body: JSON.stringify({ project_id: 'baner-heights' }),
      }),
      { params: Promise.resolve({ id: CASE_ID }) },
    )

    expect(res.status).toBe(409)
  })

  it('clears booking gate (200) once red verification is signed off AND acknowledged by buyer', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'buyer-1' } } })
    mockServerFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { id: CASE_ID, buyer_id: 'buyer-1', stage: 'verification' } }),
        }),
      }),
    })
    mockAdminFrom.mockImplementation((table: string) => {
      if (table === 'verification_summaries') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: 'ver-red',
                    status: 'red',
                    signed_off_at: '2026-12-10T10:00:00Z',
                    buyer_acknowledged_at: '2026-12-10T11:00:00Z',
                  },
                }),
              }),
            }),
          }),
        }
      }
      if (table === 'cases') {
        return {
          update: () => ({
            eq: () => ({
              select: () => ({
                single: async () => ({ data: { id: CASE_ID, stage: 'book' }, error: null }),
              }),
            }),
          }),
        }
      }
      return { insert: async () => ({ error: null }) }
    })

    const res = await postBook(
      new NextRequest(`http://localhost/api/cases/${CASE_ID}/book`, {
        method: 'POST',
        body: JSON.stringify({ project_id: 'baner-heights' }),
      }),
      { params: Promise.resolve({ id: CASE_ID }) },
    )

    expect(res.status).toBe(200)
  })
})
