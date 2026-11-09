import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const state: {
    authed: boolean
    error: unknown
    data: Record<string, unknown>
    counts: Record<string, number>
  } = { authed: true, error: null, data: {}, counts: {} }

  const builder = (table: string) => {
    const query: Record<string, unknown> = {}
    query.select = () => query
    query.eq = () => query
    query.order = () => query
    query.limit = () => query
    query.maybeSingle = async () => ({ data: state.data[table] ?? null, error: state.error })
    query.single = async () => ({ data: state.data[table] ?? null, error: state.error })
    query.then = (resolve: (value: unknown) => unknown) =>
      resolve({ data: state.data[table] ?? [], error: state.error, count: state.counts[table] ?? null })
    return query
  }

  return {
    state,
    client: { from: (table: string) => builder(table) },
  }
})

vi.mock('@/lib/admin-auth', () => ({
  isAdminAuthenticated: vi.fn(async () => mocks.state.authed),
}))
vi.mock('@/lib/supabase-server', () => ({
  createAdminSupabaseClient: () => mocks.client,
}))
vi.mock('@/lib/cache-control', () => ({ noStore: () => ({}) }))

const UUID = '11111111-1111-1111-1111-111111111111'

function request() {
  return new NextRequest(`http://localhost/api/admin/users/${UUID}`)
}

describe('GET /api/admin/users/[id]', () => {
  beforeEach(() => {
    mocks.state.authed = true
    mocks.state.error = null
    mocks.state.data = {}
    mocks.state.counts = {}
  })

  it('returns the profile, preferences, leads, saves and activity counts', async () => {
    mocks.state.data = {
      user_profiles: { id: UUID, display_name: 'Asha Rao', email: 'asha@example.com' },
      user_intents: { user_id: UUID, city: 'Pune', budget_min: 5_000_000, budget_max: null },
      leads: [
        { id: 'lead-1', name: 'Asha Rao', projects: { name: 'Skyline Heights', slug: 'skyline-heights' } },
      ],
      saved_projects: [
        { project_id: 'p1', projects: [{ name: 'Tower One', slug: 'tower-one' }] },
      ],
      user_dashboard_picks: { curated_ids: ['p1', 'p2'], rejected_ids: ['p3'] },
    }
    mocks.state.counts = { ai_chat_messages: 4 }

    const { GET } = await import('@/app/api/admin/users/[id]/route')
    const res = await GET(request(), { params: Promise.resolve({ id: UUID }) })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.user.display_name).toBe('Asha Rao')
    expect(json.intent.city).toBe('Pune')
    expect(json.leads[0].project).toEqual({ name: 'Skyline Heights', slug: 'skyline-heights' })
    expect(json.saved[0].project).toEqual({ name: 'Tower One', slug: 'tower-one' })
    expect(json.picks).toMatchObject({ curated: 2, rejected: 1 })
    expect(json.chats).toBe(4)
  })

  it('returns 404 when the profile does not exist', async () => {
    mocks.state.data = { user_profiles: null }

    const { GET } = await import('@/app/api/admin/users/[id]/route')
    const res = await GET(request(), { params: Promise.resolve({ id: UUID }) })

    expect(res.status).toBe(404)
  })

  it('returns 401 without an admin session', async () => {
    mocks.state.authed = false

    const { GET } = await import('@/app/api/admin/users/[id]/route')
    const res = await GET(request(), { params: Promise.resolve({ id: UUID }) })

    expect(res.status).toBe(401)
  })

  it('rejects an invalid id before querying the database', async () => {
    const { GET } = await import('@/app/api/admin/users/[id]/route')
    const res = await GET(new NextRequest('http://localhost/api/admin/users/nope'), {
      params: Promise.resolve({ id: 'nope' }),
    })

    expect(res.status).toBe(400)
  })
})
