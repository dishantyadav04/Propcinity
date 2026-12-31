import { NextRequest, NextResponse } from 'next/server'
import {
  RERA_CRON_DEFAULT_BATCH_SIZE,
  refreshDueReraDossiers,
} from '@/lib/rera/cron-refresh'
import { verifyCronAuthorization } from '@/lib/cron-auth'
import { logger } from '@/lib/logger'

export const maxDuration = 60
export const dynamic = 'force-dynamic'

/**
 * Pre-warms due MahaRERA dossiers (oldest / published-linked first). Vercel calls this
 * with `Authorization: Bearer $CRON_SECRET`. The daily publish-projects cron also runs the
 * same batch so Hobby projects stay within the two-cron limit; this endpoint can be scheduled
 * separately on plans that allow more crons or invoked manually.
 */
export async function GET(request: NextRequest) {
  if (!verifyCronAuthorization(request.headers.get('authorization'))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const rawLimit = Number(
    searchParams.get('limit') ?? process.env.RERA_CRON_BATCH_SIZE ?? RERA_CRON_DEFAULT_BATCH_SIZE,
  )
  const batchSize =
    Number.isFinite(rawLimit) && rawLimit >= 1 ? rawLimit : RERA_CRON_DEFAULT_BATCH_SIZE

  try {
    const summary = await refreshDueReraDossiers({ batchSize })
    return NextResponse.json(summary)
  } catch (error) {
    logger.error('[cron/refresh-rera] failed:', { detail: error })
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'RERA refresh failed' },
      { status: 500 },
    )
  }
}
