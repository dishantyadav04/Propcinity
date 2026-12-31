import { randomUUID } from 'crypto'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { logger } from '@/lib/logger'

export type BackgroundJobStatus = 'pending' | 'processing' | 'completed' | 'dead_letter'

export interface BackgroundJobRow {
  id: string
  job_type: string
  payload: Record<string, unknown>
  dedupe_key: string | null
  status: BackgroundJobStatus
  attempts: number
  max_attempts: number
  run_after: string
  locked_at: string | null
  locked_by: string | null
  last_error: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
}

export type JobHandler<TPayload = Record<string, unknown>> = (
  payload: TPayload,
  job: BackgroundJobRow,
) => Promise<void>

const handlers = new Map<string, JobHandler>()

export function registerJobHandler<TPayload = Record<string, unknown>>(
  jobType: string,
  handler: JobHandler<TPayload>,
): void {
  handlers.set(jobType, handler as JobHandler)
}

export function clearJobHandlersForTest(): void {
  handlers.clear()
}

/**
 * Exponential backoff with upper cap (1 hour) for failed background jobs.
 * Attempt 1 -> 30s, Attempt 2 -> 60s, Attempt 3 -> 120s, Attempt 4 -> 240s, ...
 */
export function computeRetryDelayMs(attempts: number): number {
  const baseMs = 30_000
  const maxMs = 60 * 60 * 1000
  const exp = Math.max(0, attempts - 1)
  return Math.min(maxMs, baseMs * 2 ** exp)
}

export interface EnqueueJobOptions {
  jobType: string
  payload: Record<string, unknown>
  dedupeKey?: string
  maxAttempts?: number
  runAfter?: Date
}

export interface EnqueueResult {
  queued: boolean
  deduplicated?: boolean
  jobId?: string
}

/**
 * Persists a job into Postgres `background_jobs`.
 * Deduplicates silently when an active job with the same `dedupeKey` already exists.
 */
export async function enqueueJob(options: EnqueueJobOptions): Promise<EnqueueResult> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    logger.warn('Background job enqueue skipped — admin DB client unavailable', {
      jobType: options.jobType,
    })
    return { queued: false }
  }

  try {
    const { data, error } = await supabase
      .from('background_jobs')
      .insert({
        job_type: options.jobType,
        payload: options.payload,
        dedupe_key: options.dedupeKey ?? null,
        max_attempts: options.maxAttempts ?? 5,
        run_after: (options.runAfter ?? new Date()).toISOString(),
      })
      .select('id')
      .single()

    if (error) {
      const code = (error as { code?: string }).code
      if (code === '23505') {
        return { queued: true, deduplicated: true }
      }
      logger.error('Failed to enqueue background job', {
        jobType: options.jobType,
        error: error.message,
        code,
      })
      return { queued: false }
    }

    return { queued: true, jobId: data?.id ? String(data.id) : undefined }
  } catch (err) {
    logger.warn('Background job enqueue threw — caller will fall back', {
      jobType: options.jobType,
      error: err instanceof Error ? err.message : String(err),
    })
    return { queued: false }
  }
}

export interface ProcessJobsSummary {
  claimed: number
  completed: number
  retried: number
  deadLettered: number
}

/**
 * Claims due jobs atomically via `claim_background_jobs` (`FOR UPDATE SKIP LOCKED`),
 * executes registered handlers, and transitions each job to `completed`, `pending` (with backoff),
 * or `dead_letter` (with Sentry alert) when `max_attempts` is exhausted.
 */
export async function processPendingJobs(options?: {
  limit?: number
  jobTypes?: string[]
  workerId?: string
}): Promise<ProcessJobsSummary> {
  const summary: ProcessJobsSummary = {
    claimed: 0,
    completed: 0,
    retried: 0,
    deadLettered: 0,
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return summary

  const workerId = options?.workerId ?? `worker-${randomUUID().slice(0, 8)}`
  const { data: claimedJobs, error: claimError } = await supabase.rpc('claim_background_jobs', {
    p_worker_id: workerId,
    p_limit: options?.limit ?? 10,
    p_job_types: options?.jobTypes ?? null,
  })

  if (claimError) {
    logger.error('Failed to claim background jobs', { error: claimError.message })
    return summary
  }

  const jobs = (claimedJobs ?? []) as BackgroundJobRow[]
  summary.claimed = jobs.length

  for (const job of jobs) {
    const handler = handlers.get(job.job_type)
    if (!handler) {
      await markJobDeadLetter(
        supabase,
        job,
        `No handler registered for job_type "${job.job_type}"`,
      )
      summary.deadLettered++
      continue
    }

    try {
      await handler(job.payload ?? {}, job)
      await supabase
        .from('background_jobs')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString(),
          locked_at: null,
          locked_by: null,
          last_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id)
      summary.completed++
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err)
      if (job.attempts >= job.max_attempts) {
        await markJobDeadLetter(supabase, job, errorMsg)
        summary.deadLettered++
      } else {
        const nextRunAt = new Date(Date.now() + computeRetryDelayMs(job.attempts)).toISOString()
        await supabase
          .from('background_jobs')
          .update({
            status: 'pending',
            run_after: nextRunAt,
            locked_at: null,
            locked_by: null,
            last_error: errorMsg.slice(0, 1000),
            updated_at: new Date().toISOString(),
          })
          .eq('id', job.id)
        logger.warn('Background job failed — scheduled retry', {
          jobId: job.id,
          jobType: job.job_type,
          attempts: job.attempts,
          maxAttempts: job.max_attempts,
          nextRunAt,
          error: errorMsg,
        })
        summary.retried++
      }
    }
  }

  return summary
}

async function markJobDeadLetter(
  supabase: NonNullable<ReturnType<typeof createAdminSupabaseClient>>,
  job: BackgroundJobRow,
  errorMsg: string,
): Promise<void> {
  await supabase
    .from('background_jobs')
    .update({
      status: 'dead_letter',
      locked_at: null,
      locked_by: null,
      last_error: errorMsg.slice(0, 1000),
      updated_at: new Date().toISOString(),
    })
    .eq('id', job.id)

  logger.error('Background job moved to dead-letter queue', {
    jobId: job.id,
    jobType: job.job_type,
    attempts: job.attempts,
    error: errorMsg,
  })
  try {
    const Sentry = await import('@sentry/nextjs')
    Sentry.captureMessage(`Background job dead-lettered: ${job.job_type}`, {
      level: 'error',
      extra: { jobId: job.id, jobType: job.job_type, attempts: job.attempts, error: errorMsg },
    })
  } catch {
    // Sentry reporting must never break DLQ transitions
  }
}

export async function retryDeadLetterJob(jobId: string): Promise<boolean> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) return false

  const { data, error } = await supabase
    .from('background_jobs')
    .update({
      status: 'pending',
      attempts: 0,
      run_after: new Date().toISOString(),
      locked_at: null,
      locked_by: null,
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', jobId)
    .eq('status', 'dead_letter')
    .select('id')
    .maybeSingle()

  return !error && Boolean(data?.id)
}
