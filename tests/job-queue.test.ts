import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => {
  const inserted: Array<Record<string, unknown>> = []
  const updates: Array<{ id: string; patch: Record<string, unknown> }> = []
  const claimed: Array<Record<string, unknown>> = []
  let insertError: { code?: string; message: string } | null = null

  return {
    inserted,
    updates,
    claimed,
    setInsertError: (err: { code?: string; message: string } | null) => {
      insertError = err
    },
    createAdminSupabaseClient: () => ({
      from: () => ({
        insert: (row: Record<string, unknown>) => ({
          select: () => ({
            single: async () => {
              if (insertError) return { data: null, error: insertError }
              const id = `job-${inserted.length + 1}`
              inserted.push({ id, ...row })
              return { data: { id }, error: null }
            },
          }),
        }),
        update: (patch: Record<string, unknown>) => ({
          eq: (_col: string, id: string) => {
            updates.push({ id, patch })
            return {
              eq: () => ({
                select: () => ({
                  maybeSingle: async () => ({ data: { id }, error: null }),
                }),
              }),
            }
          },
        }),
      }),
      rpc: async () => ({ data: [...claimed], error: null }),
    }),
  }
})

vi.mock('@/lib/supabase-server', () => ({
  createAdminSupabaseClient: state.createAdminSupabaseClient,
}))
vi.mock('@sentry/nextjs', () => ({
  captureMessage: vi.fn(),
  captureException: vi.fn(),
}))

import {
  clearJobHandlersForTest,
  computeRetryDelayMs,
  enqueueJob,
  processPendingJobs,
  registerJobHandler,
  retryDeadLetterJob,
} from '@/lib/job-queue'

describe('durable background job queue', () => {
  beforeEach(() => {
    state.inserted.length = 0
    state.updates.length = 0
    state.claimed.length = 0
    state.setInsertError(null)
    clearJobHandlersForTest()
  })

  afterEach(() => {
    clearJobHandlersForTest()
  })

  it('computes capped exponential retry backoff', () => {
    expect(computeRetryDelayMs(1)).toBe(30_000)
    expect(computeRetryDelayMs(2)).toBe(60_000)
    expect(computeRetryDelayMs(3)).toBe(120_000)
    expect(computeRetryDelayMs(20)).toBe(3_600_000)
  })

  it('enqueues a job and silently deduplicates on unique dedupe_key conflicts', async () => {
    const first = await enqueueJob({
      jobType: 'lead.notify_qualified',
      payload: { bookingRef: 'BK-1' },
      dedupeKey: 'lead-notify:BK-1',
    })
    expect(first).toEqual({ queued: true, jobId: 'job-1' })

    state.setInsertError({ code: '23505', message: 'duplicate key value' })
    const dup = await enqueueJob({
      jobType: 'lead.notify_qualified',
      payload: { bookingRef: 'BK-1' },
      dedupeKey: 'lead-notify:BK-1',
    })
    expect(dup).toEqual({ queued: true, deduplicated: true })
  })

  it('marks succeeded jobs completed, schedules backoff on transient failures, and dead-letters exhausted jobs', async () => {
    registerJobHandler('ok.job', async () => {})
    registerJobHandler('retry.job', async () => {
      throw new Error('Resend 503')
    })
    registerJobHandler('dlq.job', async () => {
      throw new Error('Upstream MahaRERA schema changed')
    })

    state.claimed.push(
      {
        id: 'j1',
        job_type: 'ok.job',
        payload: {},
        status: 'processing',
        attempts: 1,
        max_attempts: 5,
      },
      {
        id: 'j2',
        job_type: 'retry.job',
        payload: {},
        status: 'processing',
        attempts: 2,
        max_attempts: 5,
      },
      {
        id: 'j3',
        job_type: 'dlq.job',
        payload: {},
        status: 'processing',
        attempts: 5,
        max_attempts: 5,
      },
    )

    const summary = await processPendingJobs({ limit: 10 })
    expect(summary).toEqual({
      claimed: 3,
      completed: 1,
      retried: 1,
      deadLettered: 1,
    })

    const byId = new Map(state.updates.map((u) => [u.id, u.patch]))
    expect(byId.get('j1')?.status).toBe('completed')
    expect(byId.get('j2')?.status).toBe('pending')
    expect(byId.get('j2')?.last_error).toContain('Resend 503')
    expect(byId.get('j3')?.status).toBe('dead_letter')
    expect(byId.get('j3')?.last_error).toContain('MahaRERA')
  })

  it('re-queues dead-letter jobs via retryDeadLetterJob', async () => {
    expect(await retryDeadLetterJob('j3')).toBe(true)
    const patch = state.updates.find((u) => u.id === 'j3')?.patch
    expect(patch?.status).toBe('pending')
    expect(patch?.attempts).toBe(0)
  })
})
