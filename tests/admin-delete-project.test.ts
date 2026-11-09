import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const deleteFromR2 = vi.fn(async () => ({ success: true }))
  const cleanupRemovedR2Files = vi.fn(async () => {})
  const captureException = vi.fn()
  const after = vi.fn(async (cb: () => Promise<void> | void) => { await cb() })
  const state = {
    project: {
      images: ['https://images.propcinity.in/a.jpg'],
      master_plan_images: [],
      floor_plan_images: [],
      brochure_url: null,
      unit_configs: [],
    } as Record<string, unknown>,
    deleteError: null as { code?: string; message?: string } | null,
  }
  return { deleteFromR2, cleanupRemovedR2Files, captureException, after, state }
})

vi.mock('next/server', () => ({ after: mocks.after }))
vi.mock('@sentry/nextjs', () => ({ captureException: mocks.captureException }))
vi.mock('@/lib/r2', () => ({
  deleteFromR2: mocks.deleteFromR2,
  cleanupRemovedR2Files: mocks.cleanupRemovedR2Files,
}))
vi.mock('@/lib/server-cache', () => ({ cached: vi.fn(), invalidateCache: vi.fn() }))
vi.mock('@/lib/mock-data', () => ({ MOCK_PROJECTS: [] }))
vi.mock('@/lib/supabase-server', () => ({
  createAdminSupabaseClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({ data: mocks.state.project, error: null }),
        }),
      }),
      delete: () => ({
        eq: async () => ({ error: mocks.state.deleteError }),
      }),
      update: () => ({
        eq: async () => ({ error: null }),
      }),
    }),
  }),
  createServerSupabaseClient: vi.fn(),
  createStaticSupabaseClient: vi.fn(),
}))

import { adminDeleteProject } from '@/services/projects'

describe('adminDeleteProject', () => {
  beforeEach(() => {
    mocks.deleteFromR2.mockClear()
    mocks.captureException.mockClear()
    mocks.after.mockClear()
    mocks.state.deleteError = null
  })

  it('does not touch storage when the DB delete fails', async () => {
    mocks.state.deleteError = { code: '23503', message: 'FK violation' }

    await expect(adminDeleteProject('p1')).rejects.toThrow(/Cannot delete/)
    expect(mocks.deleteFromR2).not.toHaveBeenCalled()
    expect(mocks.after).not.toHaveBeenCalled()
  })

  it('cleans up R2 only after a successful delete', async () => {
    await adminDeleteProject('p1')

    expect(mocks.after).toHaveBeenCalledTimes(1)
    expect(mocks.deleteFromR2).toHaveBeenCalledWith('https://images.propcinity.in/a.jpg')
  })
})
