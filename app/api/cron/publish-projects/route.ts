import { NextRequest, NextResponse } from 'next/server'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { invalidateProject } from '@/lib/cache-invalidation'
import { refreshDueReraDossiers } from '@/lib/rera/cron-refresh'
import { verifyCronAuthorization } from '@/lib/cron-auth'
import { processPendingJobs } from '@/lib/job-queue'
import { ensureJobHandlersRegistered } from '@/lib/jobs/handlers'
import { logger } from '@/lib/logger'

export const maxDuration = 60
export const dynamic = 'force-dynamic'

/**
 * Daily scheduled publishing. Vercel calls this with `Authorization: Bearer
 * $CRON_SECRET`. Projects with a due `publish_at` become visible and the
 * schedule is cleared so the row is not picked up again. Also pre-warms a
 * daily batch of due MahaRERA dossiers to keep lookups fast.
 */
export async function GET(request: NextRequest) {
  if (!verifyCronAuthorization(request.headers.get('authorization'))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'DB unavailable' }, { status: 500 })

  const now = new Date().toISOString()

  const { data, error } = await supabase
    .from('projects')
    .update({ is_published: true, publish_at: null })
    .eq('is_published', false)
    .not('publish_at', 'is', null)
    .lte('publish_at', now)
    .select('id, slug')

  if (error) {
    logger.error('[cron/publish-projects] DB error:', { detail: error })
    return NextResponse.json({ error: 'Failed to publish scheduled projects' }, { status: 500 })
  }

  for (const project of data ?? []) {
    await invalidateProject(project.slug)
  }

  let reraRefresh: Awaited<ReturnType<typeof refreshDueReraDossiers>> | { error: string }
  try {
    reraRefresh = await refreshDueReraDossiers()
  } catch (error) {
    logger.error('[cron/publish-projects] RERA pre-warm failed:', { detail: error })
    reraRefresh = { error: 'RERA pre-warm failed' }
  }

  let jobDrain: Awaited<ReturnType<typeof processPendingJobs>> | { error: string }
  try {
    ensureJobHandlersRegistered()
    jobDrain = await processPendingJobs({ limit: 20 })
  } catch (error) {
    logger.error('[cron/publish-projects] background job drain failed:', { detail: error })
    jobDrain = { error: 'Background job drain failed' }
  }

  let reraPrune: unknown = null
  try {
    const { data: pruneData, error: pruneError } = await supabase.rpc('prune_old_rera_snapshots', {
      p_keep_per_rera: 12,
      p_envelope_days: 14,
    })
    if (pruneError) {
      logger.warn('[cron/publish-projects] RERA snapshot prune error:', { detail: pruneError })
      reraPrune = { error: 'RERA snapshot prune failed' }
    } else {
      reraPrune = pruneData
    }
  } catch (error) {
    logger.warn('[cron/publish-projects] RERA snapshot prune threw:', { detail: error })
    reraPrune = { error: 'RERA snapshot prune failed' }
  }

  return NextResponse.json({
    published: data?.length ?? 0,
    items: data,
    reraRefresh,
    jobDrain,
    reraPrune,
  })
}
