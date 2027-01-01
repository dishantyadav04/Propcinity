import { describe, expect, it, vi } from 'vitest'

const mockState = vi.hoisted(() => ({
  selectedColumns: '' as string,
  rangeArgs: null as [number, number] | null,
}))

vi.mock('@/lib/supabase-server', () => ({
  createStaticSupabaseClient: () => ({
    from: (table: string) => {
      if (table === 'projects_public') {
        return {
          select: (cols: string) => {
            mockState.selectedColumns = cols
            return {
              order: () => ({
                range: (from: number, to: number) => {
                  mockState.rangeArgs = [from, to]
                  return Promise.resolve({
                    data: [
                      {
                        id: 'p1',
                        slug: 'alpha-towers',
                        name: 'Alpha Towers',
                        builder_name: 'Alpha Group',
                        location: 'Hinjewadi',
                        city: 'Pune',
                        lat: 18.59,
                        lng: 73.73,
                        tagline: 'Smart living',
                        description: '',
                        rera_id: 'P52100000001',
                        rera_status: 'registered',
                        rera_expiry: '',
                        possession_date: '2028-12-01',
                        pros: [],
                        cons: [],
                        amenities: [],
                        images: [],
                        construction_status: 'under_construction',
                        construction_percent: 60,
                        is_published: true,
                      },
                    ],
                    count: 35,
                    error: null,
                  })
                },
              }),
            }
          },
        }
      }
      return {
        select: () => ({
          in: async () => ({ data: [], error: null }),
        }),
      }
    },
  }),
  createServerSupabaseClient: async () => null,
  createAdminSupabaseClient: () => null,
}))

import { getPublishedProjectsPaginated, PROJECT_CARD_COLUMNS } from '@/services/projects'

describe('catalog pagination & slim card projection', () => {
  it('uses slim card columns and DB-level range pagination when no unit filters are active', async () => {
    const result = await getPublishedProjectsPaginated({ page: 2, limit: 12 })

    expect(mockState.selectedColumns).toBe(PROJECT_CARD_COLUMNS)
    expect(mockState.selectedColumns).not.toContain('description')
    expect(mockState.rangeArgs).toEqual([12, 23])
    expect(result.page).toBe(2)
    expect(result.limit).toBe(12)
    expect(result.total).toBe(35)
    expect(result.totalPages).toBe(3)
    expect(result.hasMore).toBe(true)
    expect(result.items).toHaveLength(1)
    expect(result.items[0].slug).toBe('alpha-towers')
  })
})
