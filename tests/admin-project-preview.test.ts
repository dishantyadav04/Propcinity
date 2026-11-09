import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const state: { row: Record<string, unknown> | null; error: unknown } = {
    row: null,
    error: null,
  }
  const supabase = {
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({ data: state.row, error: state.error }),
        }),
      }),
    }),
  }
  return { state, supabase }
})

vi.mock('next/server', () => ({ after: vi.fn() }))
vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }))
vi.mock('@/lib/r2', () => ({
  deleteFromR2: vi.fn(),
  cleanupRemovedR2Files: vi.fn(),
}))
vi.mock('@/lib/server-cache', () => ({ cached: vi.fn(), invalidateCache: vi.fn() }))
vi.mock('@/lib/mock-data', () => ({ MOCK_PROJECTS: [] }))
vi.mock('@/lib/supabase-server', () => ({
  createAdminSupabaseClient: () => mocks.supabase,
  createServerSupabaseClient: vi.fn(),
  createStaticSupabaseClient: vi.fn(),
}))

import { adminGetProjectById } from '@/services/projects'

function draftRow() {
  return {
    id: 'project-1',
    slug: 'draft-tower',
    name: 'Draft Tower',
    builder_name: 'Draft Builders',
    location: 'Baner',
    city: 'Pune',
    lat: 18.5591,
    lng: 73.7807,
    tagline: 'Coming soon',
    description: '',
    rera_status: 'pending',
    rera_id: '',
    possession_date: '2028-06-01',
    construction_status: 'under_construction',
    construction_percent: 10,
    pros: [],
    cons: [],
    amenities: [],
    images: [],
    is_published: false,
    unit_configs: [
      {
        id: 'unit-1',
        type: '2BHK',
        area: '900',
        price: '9000000',
        price_is_plus: false,
        price_per_sqft: '10000',
        facing: [],
        images: [],
        highlights: [],
        parking: 1,
      },
    ],
  }
}

describe('adminGetProjectById', () => {
  beforeEach(() => {
    mocks.state.row = null
    mocks.state.error = null
  })

  it('returns unpublished projects, so admins can preview drafts', async () => {
    mocks.state.row = draftRow()

    const project = await adminGetProjectById('project-1')

    expect(project).not.toBeNull()
    expect(project?.isPublished).toBe(false)
    expect(project?.name).toBe('Draft Tower')
    expect(project?.unitConfigs[0]).toMatchObject({ type: '2BHK', area: 900, price: 9_000_000 })
  })

  it('returns null when the project does not exist', async () => {
    mocks.state.error = { message: 'not found' }

    expect(await adminGetProjectById('missing')).toBeNull()
  })
})
