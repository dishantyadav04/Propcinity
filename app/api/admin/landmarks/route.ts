import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'
import { shallowDiff } from '@/lib/audit'
import {
  landmarkCreateSchema,
  landmarkIdSchema,
  landmarkUpdateSchema,
} from '@/lib/landmark-schema'
import {
  DuplicateLandmarkError,
  adminCreateLandmark,
  adminDeleteLandmark,
  adminListLandmarks,
  adminUpdateLandmark,
} from '@/services/landmarks'
import { logger } from '@/lib/logger'

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })

/** GET /api/admin/landmarks — list all curated landmarks */
export async function GET(request: NextRequest) {
  if (!(await isAdminAuthenticated(request))) return unauth()

  const { searchParams } = new URL(request.url)
  const city = searchParams.get('city') ?? undefined
  const category = searchParams.get('category') ?? undefined

  try {
    const landmarks = await adminListLandmarks({ city, category })
    return NextResponse.json({ landmarks }, { headers: noStore() })
  } catch (err) {
    logger.error('[admin/landmarks] list error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to load landmarks' }, { status: 500, headers: noStore() })
  }
}

/** POST /api/admin/landmarks — create a curated landmark */
export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated(request))) return unauth()

  const body = await request.json().catch(() => null)
  const parsed = landmarkCreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid landmark payload', issues: parsed.error.flatten() },
      { status: 400, headers: noStore() },
    )
  }

  try {
    const landmark = await adminCreateLandmark(parsed.data)
    await logAdminAction(request, {
      action: 'landmark.created',
      entityType: 'landmark',
      entityId: landmark.id,
      summary: `Added landmark ${landmark.name} (${landmark.city})`,
      meta: { category: landmark.category, city: landmark.city, lat: landmark.lat, lng: landmark.lng },
      diff: shallowDiff(null, {
        name: landmark.name,
        category: landmark.category,
        city: landmark.city,
        locality: landmark.locality,
        lat: landmark.lat,
        lng: landmark.lng,
        is_active: landmark.is_active,
      }),
    })
    return NextResponse.json({ landmark }, { status: 201, headers: noStore() })
  } catch (err) {
    if (err instanceof DuplicateLandmarkError) {
      return NextResponse.json({ error: err.message }, { status: 409, headers: noStore() })
    }
    logger.error('[admin/landmarks] create error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to create landmark' }, { status: 500, headers: noStore() })
  }
}

/** PATCH /api/admin/landmarks?id=<uuid> — update a landmark */
export async function PATCH(request: NextRequest) {
  if (!(await isAdminAuthenticated(request))) return unauth()

  const idParam = new URL(request.url).searchParams.get('id')
  const idParsed = landmarkIdSchema.safeParse(idParam)
  if (!idParsed.success) {
    return NextResponse.json({ error: 'Valid id is required' }, { status: 400, headers: noStore() })
  }

  const body = await request.json().catch(() => null)
  const parsed = landmarkUpdateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid landmark update', issues: parsed.error.flatten() },
      { status: 400, headers: noStore() },
    )
  }

  try {
    const landmark = await adminUpdateLandmark(idParsed.data, parsed.data)
    await logAdminAction(request, {
      action: 'landmark.updated',
      entityType: 'landmark',
      entityId: landmark.id,
      summary: `Updated landmark ${landmark.name}`,
      meta: { fields: Object.keys(parsed.data), city: landmark.city },
    })
    return NextResponse.json({ landmark }, { headers: noStore() })
  } catch (err) {
    if (err instanceof DuplicateLandmarkError) {
      return NextResponse.json({ error: err.message }, { status: 409, headers: noStore() })
    }
    logger.error('[admin/landmarks] update error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to update landmark' }, { status: 500, headers: noStore() })
  }
}

/** DELETE /api/admin/landmarks?id=<uuid> — delete a landmark */
export async function DELETE(request: NextRequest) {
  if (!(await isAdminAuthenticated(request))) return unauth()

  const idParam = new URL(request.url).searchParams.get('id')
  const idParsed = landmarkIdSchema.safeParse(idParam)
  if (!idParsed.success) {
    return NextResponse.json({ error: 'Valid id is required' }, { status: 400, headers: noStore() })
  }

  try {
    const removed = await adminDeleteLandmark(idParsed.data)
    await logAdminAction(request, {
      action: 'landmark.deleted',
      entityType: 'landmark',
      entityId: idParsed.data,
      summary: removed ? `Deleted landmark ${removed.name}` : 'Deleted landmark',
      meta: removed ? { city: removed.city, category: removed.category } : {},
    })
    return NextResponse.json({ success: true }, { headers: noStore() })
  } catch (err) {
    logger.error('[admin/landmarks] delete error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to delete landmark' }, { status: 500, headers: noStore() })
  }
}
