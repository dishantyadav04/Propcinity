import { describe, expect, it, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const mockGetUser = vi.fn()
const mockMaybeSingle = vi.fn()

vi.mock('@/lib/supabase-server', () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: mockMaybeSingle,
        })),
      })),
    })),
  })),
  createAdminSupabaseClient: vi.fn(),
}))

import { getAdvisorSession } from '@/lib/advisor-auth'
import { proxy } from '@/proxy'

describe('Advisor auth isolation & proxy headers (Phase 5B)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects unauthenticated users', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })
    expect(await getAdvisorSession()).toBeNull()
  })

  it('rejects buyers whose app_metadata.role is not advisor (even if user_metadata spoofs role)', async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: 'buyer-1',
          email: 'buyer@example.com',
          app_metadata: { role: 'buyer' },
          user_metadata: { role: 'advisor' },
        },
      },
    })
    expect(await getAdvisorSession()).toBeNull()
  })

  it('rejects inactive advisor records even with advisor app_metadata claim', async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: 'auth-adv-disabled',
          email: 'disabled@propcinity.com',
          app_metadata: { role: 'advisor', staff_role: 'advisor' },
        },
      },
    })
    mockMaybeSingle.mockResolvedValue({
      data: {
        id: 'adv-row-disabled',
        name: 'Disabled Advisor',
        staff_role: 'advisor',
        is_active: false,
      },
    })
    expect(await getAdvisorSession()).toBeNull()
  })

  it('resolves advisor session only for active advisor row matching auth user id', async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: 'auth-adv-a',
          email: 'adv.a@propcinity.com',
          app_metadata: { role: 'advisor', staff_role: 'legal_reviewer' },
        },
      },
    })
    mockMaybeSingle.mockResolvedValue({
      data: {
        id: 'adv-row-a',
        name: 'Advocate Meera',
        staff_role: 'legal_reviewer',
        is_active: true,
      },
    })

    const session = await getAdvisorSession()
    expect(session).toEqual({
      userId: 'auth-adv-a',
      advisorId: 'adv-row-a',
      name: 'Advocate Meera',
      staffRole: 'legal_reviewer',
    })
  })

  it('sets X-Robots-Tag: noindex, nofollow and Cache-Control: no-store on /advisor routes', async () => {
    const req = new NextRequest('https://propcinity.com/advisor/cases')
    const res = await proxy(req)
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })
})
