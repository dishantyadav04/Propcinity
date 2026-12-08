import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const state = {
    authed: true,
    inviteError: null as { message: string } | null,
    roleError: null as { message: string } | null,
    dbError: null as { code: string } | null,
    deletedUserIds: [] as string[],
    updatedUsers: [] as Array<{ id: string; payload: Record<string, unknown> }>,
    auditLogs: [] as Record<string, unknown>[],
    openCases: [] as Array<{ id: string; stage: string; city: string | null }>,
  }

  const client = {
    auth: {
      admin: {
        inviteUserByEmail: vi.fn(async () =>
          state.inviteError
            ? { data: null, error: state.inviteError }
            : { data: { user: { id: 'auth-user-1' } }, error: null },
        ),
        updateUserById: vi.fn(async (id: string, payload: Record<string, unknown>) => {
          state.updatedUsers.push({ id, payload })
          return { data: {}, error: state.roleError }
        }),
        deleteUser: vi.fn(async (id: string) => {
          state.deletedUserIds.push(id)
          return { data: {}, error: null }
        }),
      },
    },
    from(table: string) {
      if (table === 'cases') {
        const q: Record<string, unknown> = {}
        q.select = () => q
        q.eq = () => q
        q.in = () => Promise.resolve({ data: state.openCases, error: null })
        return q
      }
      const q: Record<string, unknown> = {}
      q.select = () => q
      q.ilike = () => q
      q.eq = () => q
      q.maybeSingle = async () => ({
        data: { id: '11111111-1111-1111-1111-111111111111', user_id: 'auth-user-1', name: 'Rohan', is_active: true },
        error: null,
      })
      q.insert = () => q
      q.update = () => q
      q.single = async () =>
        state.dbError
          ? { data: null, error: state.dbError }
          : {
              data: {
                id: '11111111-1111-1111-1111-111111111111',
                name: 'Rohan Deshmukh',
                staff_role: 'legal_reviewer',
                is_active: true,
              },
              error: null,
            }
      return q
    },
  }

  return { state, client }
})

vi.mock('@/lib/admin-auth', () => ({
  isAdminAuthenticated: vi.fn(async () => mocks.state.authed),
}))
vi.mock('@/lib/supabase-server', () => ({
  createAdminSupabaseClient: () => mocks.client,
}))
vi.mock('@/lib/cache-control', () => ({ noStore: () => ({}) }))
vi.mock('@/lib/rate-limit', () => ({
  advisorInviteLimiter: null,
  getClientIp: () => '127.0.0.1',
  checkRateLimit: vi.fn(async () => ({ limited: false })),
}))
vi.mock('@/lib/admin-audit-server', () => ({
  logAdminAction: vi.fn(async (_req: unknown, entry: Record<string, unknown>) => {
    mocks.state.auditLogs.push(entry)
  }),
}))

describe('Admin advisor invite & lifecycle API', () => {
  beforeEach(() => {
    mocks.state.authed = true
    mocks.state.inviteError = null
    mocks.state.roleError = null
    mocks.state.dbError = null
    mocks.state.deletedUserIds = []
    mocks.state.updatedUsers = []
    mocks.state.auditLogs = []
    mocks.state.openCases = []
  })

  it('returns 401 without an admin session', async () => {
    mocks.state.authed = false
    const { POST } = await import('@/app/api/admin/advisors/invite/route')
    const res = await POST(
      new NextRequest('http://localhost/api/admin/advisors/invite', {
        method: 'POST',
        body: JSON.stringify({ name: 'Rohan', email: 'rohan@propcinity.in' }),
      }),
    )
    expect(res.status).toBe(401)
  })

  it('rejects invalid input with 400', async () => {
    const { POST } = await import('@/app/api/admin/advisors/invite/route')
    const res = await POST(
      new NextRequest('http://localhost/api/admin/advisors/invite', {
        method: 'POST',
        body: JSON.stringify({ name: 'A', email: 'not-an-email' }),
      }),
    )
    expect(res.status).toBe(400)
  })

  it('rolls back auth user when setting app_metadata role claim fails', async () => {
    mocks.state.roleError = { message: 'claim failure' }
    const { POST } = await import('@/app/api/admin/advisors/invite/route')
    const res = await POST(
      new NextRequest('http://localhost/api/admin/advisors/invite', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Adv. Meera Deshpande',
          email: 'meera@propcinity.in',
          staff_role: 'legal_reviewer',
        }),
      }),
    )
    expect(res.status).toBe(500)
    expect(mocks.state.deletedUserIds).toEqual(['auth-user-1'])
  })

  it('invites advisor, writes app_metadata role, and logs admin audit entry', async () => {
    const { POST } = await import('@/app/api/admin/advisors/invite/route')
    const res = await POST(
      new NextRequest('http://localhost/api/admin/advisors/invite', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Adv. Meera Deshpande',
          email: 'meera@propcinity.in',
          staff_role: 'legal_reviewer',
          cities: ['Pune'],
          languages: ['English', 'Marathi'],
        }),
      }),
    )
    expect(res.status).toBe(201)
    expect(mocks.state.updatedUsers[0]).toEqual({
      id: 'auth-user-1',
      payload: { app_metadata: { role: 'advisor', staff_role: 'legal_reviewer' } },
    })
    expect(mocks.state.auditLogs[0]?.action).toBe('advisor.invited')
  })

  it('bans auth user and returns open cases on advisor deactivation', async () => {
    mocks.state.openCases = [{ id: 'case-1', stage: 'verification', city: 'Pune' }]
    const { PATCH } = await import('@/app/api/admin/advisors/[id]/route')
    const res = await PATCH(
      new NextRequest('http://localhost/api/admin/advisors/11111111-1111-1111-1111-111111111111', {
        method: 'PATCH',
        body: JSON.stringify({ is_active: false }),
      }),
      { params: Promise.resolve({ id: '11111111-1111-1111-1111-111111111111' }) },
    )
    const json = await res.json()
    expect(res.status).toBe(200)
    expect(mocks.state.updatedUsers[0]?.payload).toMatchObject({ ban_duration: '876000h' })
    expect(json.openCases).toHaveLength(1)
  })
})
