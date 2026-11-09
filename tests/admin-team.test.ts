import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const state = {
    authed: true,
    advisors: [] as Record<string, unknown>[],
    stats: { active: 0, overdue: 0, won: 0, total: 0 },
  }

  function leadQuery() {
    let won = false
    let activeScope = false
    let followUp = false
    const query: Record<string, unknown> = {}
    query.select = () => query
    query.eq = (column: string, value: unknown) => {
      if (column === 'status' && value === 'closed_won') won = true
      return query
    }
    query.in = (column: string) => {
      if (column === 'status') activeScope = true
      return query
    }
    query.not = () => query
    query.lt = (column: string) => {
      if (column === 'next_follow_up_at') followUp = true
      return query
    }
    query.then = (resolve: (value: unknown) => unknown) => {
      const count = won
        ? state.stats.won
        : followUp
          ? state.stats.overdue
          : activeScope
            ? state.stats.active
            : state.stats.total
      return resolve({ count, error: null })
    }
    return query
  }

  const client = {
    from(table: string) {
      if (table === 'advisors') {
        const query: Record<string, unknown> = {}
        query.select = () => query
        query.order = () => query
        query.then = (resolve: (value: unknown) => unknown) =>
          resolve({ data: state.advisors, error: null })
        return query
      }
      return leadQuery()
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

const UUID = '11111111-1111-1111-1111-111111111111'

describe('GET /api/admin/team', () => {
  beforeEach(() => {
    mocks.state.authed = true
    mocks.state.advisors = [{ id: UUID, name: 'Asha', is_active: true }]
    mocks.state.stats = { active: 0, overdue: 0, won: 0, total: 0 }
  })

  it('returns each advisor with their workload counts', async () => {
    mocks.state.stats = { active: 4, overdue: 2, won: 3, total: 12 }

    const { GET } = await import('@/app/api/admin/team/route')
    const res = await GET(new NextRequest('http://localhost/api/admin/team'))
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.team[0]).toMatchObject({
      id: UUID,
      name: 'Asha',
      stats: { active: 4, overdue: 2, won: 3, total: 12 },
    })
  })

  it('returns 401 without an admin session', async () => {
    mocks.state.authed = false

    const { GET } = await import('@/app/api/admin/team/route')
    const res = await GET(new NextRequest('http://localhost/api/admin/team'))

    expect(res.status).toBe(401)
  })
})
