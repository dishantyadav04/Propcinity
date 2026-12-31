import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import * as Sentry from '@sentry/nextjs'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { logAdminAction } from '@/lib/admin-audit-server'
import { invalidateProject } from '@/lib/cache-invalidation'
import { parseProjectImportRows } from '@/lib/project-import'
import { adminImportProjects } from '@/services/projects'
import { logger } from '@/lib/logger'

const MAX_ROWS = 200

const bodySchema = z.object({
  csv: z.string().min(1, 'CSV content is required').max(2_000_000, 'CSV file is too large'),
})

export async function POST(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedBody = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsedBody.success) {
    return NextResponse.json({ error: 'Invalid CSV payload' }, { status: 400 })
  }

  const { rows, headerErrors } = parseProjectImportRows(parsedBody.data.csv)
  if (headerErrors.length > 0) {
    return NextResponse.json({ error: 'Invalid CSV', formErrors: headerErrors }, { status: 400 })
  }

  if (rows.length > MAX_ROWS) {
    return NextResponse.json(
      { error: `Import at most ${MAX_ROWS} projects at a time.` },
      { status: 400 }
    )
  }

  const valid = rows.filter((row) => row.errors.length === 0)
  const invalid = rows
    .filter((row) => row.errors.length > 0)
    .map((row) => ({ line: row.line, name: row.name, errors: row.errors }))

  if (valid.length === 0) {
    return NextResponse.json(
      { error: 'No valid rows to import', invalid },
      { status: 400 }
    )
  }

  try {
    const result = await adminImportProjects(
      valid.map((row) => ({ line: row.line, name: row.name, payload: row.payload }))
    )
    await Promise.all(result.created.map((row) => invalidateProject(row.slug)))
    await logAdminAction(request, {
      action: 'project.imported',
      entityType: 'project',
      summary: `Imported ${result.created.length} project${result.created.length === 1 ? '' : 's'} from CSV`,
      meta: {
        created: result.created.length,
        failed: result.failed.length,
        invalid: invalid.length,
      },
    })

    return NextResponse.json({
      success: result.created.length > 0,
      created: result.created.length,
      failed: result.failed.length,
      invalid,
      failures: result.failed,
    })
  } catch (err) {
    logger.error('[POST /api/admin/projects/import]', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Import failed' }, { status: 500 })
  }
}
