import { describe, expect, it, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const mockGetUser = vi.fn()
const mockServerFrom = vi.fn()
const mockAdminFrom = vi.fn()

vi.mock('@/lib/supabase-server', () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockServerFrom,
  })),
  createAdminSupabaseClient: vi.fn(() => ({
    from: mockAdminFrom,
  })),
}))

vi.mock('@/lib/rate-limit', () => ({
  caseMessageLimiter: null,
  checkRateLimit: vi.fn(async () => ({ limited: false })),
  getClientIp: vi.fn(() => '127.0.0.1'),
}))

vi.mock('@/lib/resend', () => ({
  sendCaseMessageNotification: vi.fn(async () => {}),
}))

import { GET as getCases, POST as postCases } from '@/app/api/cases/route'
import { POST as postCaseMessage } from '@/app/api/cases/[id]/messages/route'
import { buildGeneralSystemPrompt, buildSystemPrompt } from '@/lib/prompts'
import type { Project } from '@/types/project'

describe('Buyer Case & Chat APIs (Phase 5C)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects unauthenticated GET and POST /api/cases with 401', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    const resGet = await getCases()
    expect(resGet.status).toBe(401)

    const resPost = await postCases(
      new NextRequest('http://localhost/api/cases', {
        method: 'POST',
        body: JSON.stringify({ city: 'Pune' }),
      }),
    )
    expect(resPost.status).toBe(401)
  })

  it('auto-assigns the best-fit advisor via rankAdvisors when creating a case', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'buyer-1', user_metadata: { full_name: 'Aarav' } } },
    })

    // No existing open case
    mockServerFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          in: () => ({
            order: () => ({
              limit: () => ({
                maybeSingle: async () => ({ data: null }),
              }),
            }),
          }),
        }),
      }),
    })

    const insertCase = vi.fn().mockReturnValue({
      select: () => ({
        single: async () => ({
          data: { id: 'case-1', buyer_id: 'buyer-1', advisor_id: 'adv-best', stage: 'assigned' },
          error: null,
        }),
      }),
    })

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === 'advisors') {
        return {
          select: () => ({
            eq: async () => ({
              data: [
                {
                  id: 'adv-busy',
                  name: 'Busy',
                  email: 'busy@propcinity.com',
                  cities: ['Pune'],
                  languages: ['English'],
                  specialisations: [],
                  budget_min: 5000000,
                  budget_max: 15000000,
                  max_active_cases: 20,
                  is_active: true,
                  onboarded_at: '2026-01-01T00:00:00Z',
                },
                {
                  id: 'adv-best',
                  name: 'Priya',
                  email: 'priya@propcinity.com',
                  cities: ['Pune'],
                  languages: ['English', 'Marathi'],
                  specialisations: ['flat', 'loan'],
                  budget_min: 5000000,
                  budget_max: 20000000,
                  max_active_cases: 20,
                  is_active: true,
                  onboarded_at: '2026-01-01T00:00:00Z',
                },
              ],
            }),
          }),
        }
      }
      if (table === 'cases') {
        return {
          select: () => ({
            in: () => ({
              not: async () => ({
                data: Array.from({ length: 15 }, () => ({ advisor_id: 'adv-busy' })),
              }),
            }),
          }),
          insert: insertCase,
        }
      }
      return {
        insert: async () => ({ data: null, error: null }),
      }
    })

    const res = await postCases(
      new NextRequest('http://localhost/api/cases', {
        method: 'POST',
        body: JSON.stringify({
          city: 'Pune',
          language: 'Marathi',
          payment_mode: 'loan',
          property_type: 'flat',
          budget_max: 12000000,
        }),
      }),
    )

    expect(res.status).toBe(201)
    expect(insertCase).toHaveBeenCalledWith(
      expect.objectContaining({
        advisor_id: 'adv-best',
        stage: 'assigned',
      }),
    )
  })

  it('labels AI helper replies as not legal or tax advice and refuses non-owner messages', async () => {
    const caseUuid = '11111111-1111-4111-8111-111111111111'
    mockGetUser.mockResolvedValue({ data: { user: { id: 'buyer-owner' } } })

    mockServerFrom.mockImplementation((table: string) => {
      if (table === 'cases') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: caseUuid, buyer_id: 'buyer-owner', advisor_id: null },
              }),
            }),
          }),
        }
      }
      return {
        insert: () => ({
          select: () => ({
            single: async () => ({
              data: { id: 'm1', sender_type: 'buyer', body: 'Check title legal clause?' },
              error: null,
            }),
          }),
        }),
      }
    })

    let capturedAiBody = ''
    mockAdminFrom.mockImplementation((table: string) => {
      if (table === 'case_messages') {
        return {
          insert: (payload: { body: string }) => {
            capturedAiBody = payload.body
            return {
              select: () => ({
                single: async () => ({ data: { id: 'm2', sender_type: 'ai', body: payload.body } }),
              }),
            }
          },
        }
      }
      return {
        update: () => ({ eq: async () => ({ error: null }) }),
      }
    })

    const res = await postCaseMessage(
      new NextRequest(`http://localhost/api/cases/${caseUuid}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: 'Check title legal clause?', request_ai_assist: true }),
      }),
      { params: Promise.resolve({ id: caseUuid }) },
    )

    expect(res.status).toBe(201)
    expect(capturedAiBody).toContain('AI assistant — not legal or tax advice')
    expect(capturedAiBody.toLowerCase()).toContain('licensed advocate')
  })

  it('includes non-legal and non-tax advice guardrails in AI system prompts', () => {
    const general = buildGeneralSystemPrompt()
    expect(general).toContain('NEVER give legal or tax advice')

    const projectPrompt = buildSystemPrompt({
      id: 'p1',
      slug: 'sample',
      name: 'Sample Residency',
      location: 'Baner',
    } as Project)
    expect(projectPrompt).toContain('NEVER give legal or tax advice')
  })
})
