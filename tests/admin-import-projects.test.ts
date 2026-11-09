import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const state = {
    taken: new Set<string>(),
    badNames: new Set<string>(),
  }
  const supabase = {
    from: () => ({
      insert: (payload: Record<string, unknown>) => ({
        select: () => ({
          single: async () => {
            if (state.badNames.has(String(payload.name))) {
              return { data: null, error: { code: '42501', message: 'permission denied' } }
            }
            if (state.taken.has(String(payload.slug))) {
              return { data: null, error: { code: '23505', message: 'duplicate slug' } }
            }
            state.taken.add(String(payload.slug))
            return { data: { id: `id-${payload.slug}` }, error: null }
          },
        }),
      }),
    }),
  }
  return { state, supabase }
})

vi.mock('next/server', () => ({ after: vi.fn() }))
vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }))
vi.mock('@/lib/r2', () => ({ deleteFromR2: vi.fn(), cleanupRemovedR2Files: vi.fn() }))
vi.mock('@/lib/server-cache', () => ({ cached: vi.fn(), invalidateCache: vi.fn() }))
vi.mock('@/lib/mock-data', () => ({ MOCK_PROJECTS: [] }))
vi.mock('@/lib/supabase-server', () => ({
  createAdminSupabaseClient: () => mocks.supabase,
  createServerSupabaseClient: vi.fn(),
  createStaticSupabaseClient: vi.fn(),
}))

import { adminImportProjects } from '@/services/projects'

const row = (line: number, name: string, slug: string) => ({
  line,
  name,
  payload: { name, slug, is_published: false },
})

describe('adminImportProjects', () => {
  beforeEach(() => {
    mocks.state.taken.clear()
    mocks.state.badNames.clear()
  })

  it('inserts every valid row', async () => {
    const result = await adminImportProjects([row(2, 'One', 'one'), row(3, 'Two', 'two')])

    expect(result.failed).toEqual([])
    expect(result.created).toEqual([
      { line: 2, id: 'id-one', slug: 'one' },
      { line: 3, id: 'id-two', slug: 'two' },
    ])
  })

  it('retries a duplicate slug with a numeric suffix', async () => {
    mocks.state.taken.add('one')
    mocks.state.taken.add('one-2')

    const result = await adminImportProjects([row(2, 'One', 'one')])

    expect(result.created).toEqual([{ line: 2, id: 'id-one-3', slug: 'one-3' }])
  })

  it('does not let one failed row abort the rest', async () => {
    mocks.state.badNames.add('Bad')

    const result = await adminImportProjects([
      row(2, 'Bad', 'bad'),
      row(3, 'Good', 'good'),
    ])

    expect(result.failed).toEqual([{ line: 2, name: 'Bad', error: 'Could not save this row.' }])
    expect(result.created).toEqual([{ line: 3, id: 'id-good', slug: 'good' }])
  })
})
