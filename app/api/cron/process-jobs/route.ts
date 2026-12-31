import { NextRequest, NextResponse } from 'next/server'
import { verifyCronAuthorization } from '@/lib/cron-auth'
import { processPendingJobs } from '@/lib/job-queue'
import { ensureJobHandlersRegistered } from '@/lib/jobs/handlers'
import { logger } from '@/lib/logger'

export const maxDuration = 60
export const dynamic = 'force-dynamic'

/**
 * GET /api/cron/process-jobs
 * Drains pending and retry-eligible jobs from `background_jobs` (lead emails, ops alerts,
 * isolated MahaRERA refreshes). Protected by `CRON_SECRET`.
 */
export async function GET(request: NextRequest) {
  if (!verifyCronAuthorization(request.headers.get('authorization'))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  ensureJobHandlersRegistered()

  const { searchParams } = new URL(request.url)
  const rawLimit = Number(searchParams.get('limit') ?? 15)
  const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 50) : 15

  try {
    const summary = await processPendingJobs({ limit })
    return NextResponse.json(summary)
  } catch (error) {
    logger.error('[cron/process-jobs] worker execution failed', { detail: error })
    return NextResponse.json({ error: 'Job worker failed' }, { status: 500 })
  }
}
