import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { noStore } from '@/lib/cache-control'
import { invalidateCache } from '@/lib/server-cache'
import { reraCacheKeys } from '@/lib/cache-keys'
import { logAdminAction } from '@/lib/admin-audit-server'
import { normalizeReraId } from '@/lib/rera/capture-format'
import { getReraCacheStats } from '@/lib/rera/rera-cache'
import { adminDeleteReraDossier, adminListReraStatus } from '@/services/rera-dossiers'
import { logger } from '@/lib/logger'

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })

/** GET /api/admin/rera — list all project RERA IDs & weekly dossier sync status */
export async function GET(request: NextRequest) {
  if (!(await isAdminAuthenticated(request))) return unauth()
  try {
    const [data, cacheStats] = await Promise.all([
      adminListReraStatus(),
      getReraCacheStats().catch(() => ({})),
    ])
    return NextResponse.json({ ...data, cacheStats }, { headers: noStore() })
  } catch (err) {
    logger.error('[admin/rera] list error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to load RERA status' }, { status: 500, headers: noStore() })
  }
}

/** DELETE /api/admin/rera?reraId=P521... — remove a stored dossier & its snapshots */
export async function DELETE(request: NextRequest) {
  if (!(await isAdminAuthenticated(request))) return unauth()
  const rawId = new URL(request.url).searchParams.get('reraId') ?? ''
  const reraId = normalizeReraId(rawId)
  if (!reraId) {
    return NextResponse.json({ error: 'Valid reraId is required' }, { status: 400, headers: noStore() })
  }

  try {
    await adminDeleteReraDossier(reraId)
    await Promise.all(reraCacheKeys(reraId).map((key) => invalidateCache(key)))
    await logAdminAction(request, {
      action: 'rera_dossier.deleted',
      entityType: 'rera_dossier',
      entityId: reraId,
      summary: `Deleted RERA dossier ${reraId}`,
    })
    return NextResponse.json({ success: true, reraId }, { headers: noStore() })
  } catch (err) {
    logger.error('[admin/rera] delete error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to delete RERA dossier' }, { status: 500, headers: noStore() })
  }
}
