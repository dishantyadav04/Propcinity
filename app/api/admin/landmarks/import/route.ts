import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'
import { landmarkBulkImportSchema } from '@/lib/landmark-schema'
import { parseLandmarksCsv } from '@/lib/landmarks'
import { adminBulkImportLandmarks } from '@/services/landmarks'
import { logger } from '@/lib/logger'

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })

/** POST /api/admin/landmarks/import — bulk import landmarks via CSV string or JSON array */
export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated(request))) return unauth()

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400, headers: noStore() })
  }

  let itemsToImport
  let rowErrors: { row: number; message: string }[] = []

  if (typeof (body as { csv?: unknown }).csv === 'string') {
    const csvText = (body as { csv: string }).csv
    if (csvText.length > 2_000_000) {
      return NextResponse.json(
        { error: 'CSV payload too large (max 2MB)' },
        { status: 413, headers: noStore() },
      )
    }
    const parsedCsv = parseLandmarksCsv(csvText)
    itemsToImport = parsedCsv.rows
    rowErrors = parsedCsv.errors
    if (itemsToImport.length > 500) {
      return NextResponse.json(
        { error: 'Maximum 500 landmarks can be imported per batch' },
        { status: 400, headers: noStore() },
      )
    }
    if (itemsToImport.length === 0) {
      return NextResponse.json(
        { error: rowErrors[0]?.message ?? 'No valid rows found in CSV', rowErrors },
        { status: 400, headers: noStore() },
      )
    }
  } else {
    const parsed = landmarkBulkImportSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid landmarks payload', issues: parsed.error.flatten() },
        { status: 400, headers: noStore() },
      )
    }
    itemsToImport = parsed.data.landmarks
  }

  try {
    const result = await adminBulkImportLandmarks(itemsToImport)
    await logAdminAction(request, {
      action: 'landmark.created',
      entityType: 'landmark',
      entityId: null,
      summary: `Bulk imported ${result.inserted} landmarks (${result.skipped} duplicates skipped)`,
      meta: { inserted: result.inserted, skipped: result.skipped, csvErrors: rowErrors.length },
    })
    return NextResponse.json(
      { ...result, rowErrors },
      { status: 201, headers: noStore() },
    )
  } catch (err) {
    logger.error('[admin/landmarks/import] error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Bulk import failed' }, { status: 500, headers: noStore() })
  }
}
