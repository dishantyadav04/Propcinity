import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'
import { landmarkRecalculateSchema } from '@/lib/landmark-schema'
import { computeProjectNearbyFromCatalog, recalculateProjectsNearby } from '@/services/landmarks'
import type { ManualNearbyLocation } from '@/types/project'
import { logger } from '@/lib/logger'

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })

/**
 * POST /api/admin/landmarks/recalculate
 * - preview: true  -> calculates merged nearby locations for { lat, lng, city, existing } without writing to DB
 * - preview: false -> recalculates and persists projects.nearby_locations for a project, city, or all projects
 */
export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated(request))) return unauth()

  const body = await request.json().catch(() => ({}))
  const parsed = landmarkRecalculateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid recalculate request', issues: parsed.error.flatten() },
      { status: 400, headers: noStore() },
    )
  }

  const { preview, city, projectId, projectIds, lat, lng, maxPerCategory, existing } = parsed.data

  try {
    if (preview) {
      if (lat === undefined || lng === undefined) {
        return NextResponse.json(
          { error: 'lat and lng are required for preview calculation' },
          { status: 400, headers: noStore() },
        )
      }
      const result = await computeProjectNearbyFromCatalog({
        lat,
        lng,
        city,
        existing: existing as ManualNearbyLocation[] | undefined,
        maxPerCategory,
      })
      return NextResponse.json(result, { headers: noStore() })
    }

    const ids = projectIds?.length ? projectIds : projectId ? [projectId] : undefined
    const summary = await recalculateProjectsNearby({
      city,
      projectIds: ids,
      maxPerCategory,
    })

    await logAdminAction(request, {
      action: 'landmark.updated',
      entityType: 'landmark',
      entityId: projectId ?? null,
      summary: `Recalculated nearby landmarks for ${summary.projectsUpdated} project${summary.projectsUpdated === 1 ? '' : 's'}${city ? ` (${city})` : ''}`,
      meta: { ...summary, city: city ?? 'all', maxPerCategory },
    })

    return NextResponse.json({ summary }, { headers: noStore() })
  } catch (err) {
    logger.error('[admin/landmarks/recalculate] error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to recalculate nearby landmarks' }, { status: 500, headers: noStore() })
  }
}
