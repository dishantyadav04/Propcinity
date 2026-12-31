import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdminSession } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { processPendingJobs, retryDeadLetterJob } from '@/lib/job-queue'
import { ensureJobHandlersRegistered } from '@/lib/jobs/handlers'
import { noStore } from '@/lib/cache-control'

const retrySchema = z.object({
  action: z.enum(['retry', 'drain']),
  jobId: z.string().uuid().optional(),
})

/**
 * GET /api/admin/jobs
 * Inspects background queue health and dead-letter queue (DLQ) entries.
 */
export async function GET(request: NextRequest) {
  const session = await requireAdminSession(request)
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503, headers: noStore() })
  }

  const statusFilter = request.nextUrl.searchParams.get('status')
  let query = supabase
    .from('background_jobs')
    .select('id, job_type, status, attempts, max_attempts, run_after, last_error, created_at, updated_at, completed_at')
    .order('created_at', { ascending: false })
    .limit(100)

  if (statusFilter && ['pending', 'processing', 'completed', 'dead_letter'].includes(statusFilter)) {
    query = query.eq('status', statusFilter)
  }

  const { data, error } = await query
  if (error) {
    return NextResponse.json({ error: 'Failed to load jobs' }, { status: 500, headers: noStore() })
  }

  return NextResponse.json({ jobs: data ?? [] }, { headers: noStore() })
}

/**
 * POST /api/admin/jobs
 * Re-queues a dead-letter job or triggers an immediate worker drain (super_admin / editor).
 */
export async function POST(request: NextRequest) {
  const session = await requireAdminSession(request, ['super_admin', 'editor'])
  if (!session) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: noStore() })
  }

  const body = await request.json().catch(() => null)
  const parsed = retrySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400, headers: noStore() })
  }

  if (parsed.data.action === 'retry') {
    if (!parsed.data.jobId) {
      return NextResponse.json({ error: 'jobId is required for retry' }, { status: 400, headers: noStore() })
    }
    const ok = await retryDeadLetterJob(parsed.data.jobId)
    if (!ok) {
      return NextResponse.json({ error: 'Dead-letter job not found' }, { status: 404, headers: noStore() })
    }
    return NextResponse.json({ retried: true }, { headers: noStore() })
  }

  ensureJobHandlersRegistered()
  const summary = await processPendingJobs({ limit: 15 })
  return NextResponse.json({ summary }, { headers: noStore() })
}
