import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  type Row = Record<string, unknown>
  const state: {
    source: Row & { unit_configs?: Row[] }
    slugs: string[]
    insertedProject: Row | null
    insertedUnits: Row[] | null
    unitError: { message: string } | null
    rolledBack: boolean
    sourceMissing: boolean
  } = {
    source: {},
    slugs: [],
    insertedProject: null,
    insertedUnits: null,
    unitError: null,
    rolledBack: false,
    sourceMissing: false,
  }

  const supabase = {
    from(table: string) {
      if (table === 'projects') {
        return {
          select(columns: string) {
            if (columns === 'slug') {
              return {
                like: async () => ({
                  data: state.slugs.map((slug) => ({ slug })),
                  error: null,
                }),
              }
            }
            return {
              eq: () => ({
                single: async () => ({
                  data: state.sourceMissing ? null : state.source,
                  error: state.sourceMissing ? { message: 'not found' } : null,
                }),
              }),
            }
          },
          insert(payload: Row) {
            state.insertedProject = payload
            return {
              select: () => ({
                single: async () => ({ data: { id: 'cloned-id' }, error: null }),
              }),
            }
          },
          delete() {
            return {
              eq: async () => {
                state.rolledBack = true
                return { error: null }
              },
            }
          },
        }
      }
      if (table === 'unit_configs') {
        return {
          insert: async (units: Row[]) => {
            state.insertedUnits = units
            return { error: state.unitError }
          },
        }
      }
      throw new Error(`Unexpected table ${table}`)
    },
  }

  return { state, supabase }
})

vi.mock('next/server', () => ({ after: vi.fn() }))
vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }))
vi.mock('@/lib/r2', () => ({
  deleteFromR2: vi.fn(async () => ({ success: true })),
  cleanupRemovedR2Files: vi.fn(async () => {}),
}))
vi.mock('@/lib/server-cache', () => ({ cached: vi.fn(), invalidateCache: vi.fn() }))
vi.mock('@/lib/mock-data', () => ({ MOCK_PROJECTS: [] }))
vi.mock('@/lib/supabase-server', () => ({
  createAdminSupabaseClient: () => mocks.supabase,
  createServerSupabaseClient: vi.fn(),
  createStaticSupabaseClient: vi.fn(),
}))

import { adminCloneProject } from '@/services/projects'

function seedSource() {
  mocks.state.source = {
    id: 'source-id',
    slug: 'skyline-heights',
    name: 'Skyline Heights',
    is_published: true,
    created_at: '2026-01-01',
    updated_at: '2026-02-01',
    builder_name: 'Skyline Builders',
    unit_configs: [
      {
        id: 'unit-1',
        project_id: 'source-id',
        type: '2BHK',
        area: 900,
        price: 9_000_000,
        price_per_sqft: 10_000,
        created_at: '2026-01-01',
      },
    ],
  }
}

describe('adminCloneProject', () => {
  beforeEach(() => {
    mocks.state.slugs = []
    mocks.state.insertedProject = null
    mocks.state.insertedUnits = null
    mocks.state.unitError = null
    mocks.state.rolledBack = false
    mocks.state.sourceMissing = false
    seedSource()
  })

  it('creates an unpublished copy with a fresh slug', async () => {
    const clone = await adminCloneProject('source-id')

    expect(clone).toEqual({ id: 'cloned-id', slug: 'skyline-heights-copy' })
    expect(mocks.state.insertedProject).toMatchObject({
      slug: 'skyline-heights-copy',
      name: 'Skyline Heights (Copy)',
      is_published: false,
      builder_name: 'Skyline Builders',
    })
    expect(mocks.state.insertedProject).not.toHaveProperty('id')
    expect(mocks.state.insertedProject).not.toHaveProperty('created_at')
    expect(mocks.state.insertedProject).not.toHaveProperty('updated_at')
  })

  it('does not copy row ids, project links or generated columns into units', async () => {
    await adminCloneProject('source-id')

    expect(mocks.state.insertedUnits).toEqual([
      {
        project_id: 'cloned-id',
        type: '2BHK',
        area: 900,
        price: 9_000_000,
      },
    ])
  })

  it('picks the next free suffix when the first copy slug is taken', async () => {
    mocks.state.slugs = ['skyline-heights-copy', 'skyline-heights-copy-2']

    const clone = await adminCloneProject('source-id')

    expect(clone.slug).toBe('skyline-heights-copy-3')
  })

  it('deletes the half-created project when unit cloning fails', async () => {
    mocks.state.unitError = { message: 'insert failed' }

    await expect(adminCloneProject('source-id')).rejects.toThrow(/unit_configs clone failed/i)
    expect(mocks.state.rolledBack).toBe(true)
  })

  it('reports a missing source project', async () => {
    mocks.state.sourceMissing = true

    await expect(adminCloneProject('missing')).rejects.toThrow(/not found/i)
  })
})
