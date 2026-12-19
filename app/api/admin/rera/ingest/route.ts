import { timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { noStore } from '@/lib/cache-control'
import { invalidateCache } from '@/lib/server-cache'
import { reraCacheKeys } from '@/lib/cache-keys'
import { logAdminAction } from '@/lib/admin-audit-server'
import { CaptureEnvelopeSchema } from '@/lib/rera/capture-format'
import { adminIngestReraCapture } from '@/services/rera-dossiers'

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })

function hasValidIngestToken(request: NextRequest): boolean {
  const configured = process.env.RERA_INGEST_TOKEN?.trim()
  if (!configured) return false
  const header = request.headers.get('authorization') ?? ''
  if (!header.toLowerCase().startsWith('bearer ')) return false
  const provided = header.slice(7).trim()
  if (!provided) return false
  const a = Buffer.from(configured, 'utf8')
  const b = Buffer.from(provided, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

/**
 * POST /api/admin/rera/ingest
 * Accepts a PropLedger-compatible MahaRERA CaptureEnvelope JSON payload from either:
 * 1. An authenticated Propcinity admin session (uploading from /admin/rera), OR
 * 2. A weekly CLI/script upload bearing `Authorization: Bearer <RERA_INGEST_TOKEN>`.
 */
export async function POST(request: NextRequest) {
  const isTokenAuthed = hasValidIngestToken(request)
  const isSessionAuthed = isTokenAuthed ? false : await isAdminAuthenticated(request)

  if (!isTokenAuthed && !isSessionAuthed) {
    return unauth()
  }

  const body = await request.json().catch(() => null)
  const parsed = CaptureEnvelopeSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? 'Invalid MahaRERA capture envelope',
        issues: parsed.error.flatten(),
      },
      { status: 400, headers: noStore() },
    )
  }

  try {
    const result = await adminIngestReraCapture(parsed.data)
    await Promise.all(reraCacheKeys(result.reraId).map((key) => invalidateCache(key)))

    if (isSessionAuthed) {
      await logAdminAction(request, {
        action: 'rera_dossier.ingested',
        entityType: 'rera_dossier',
        entityId: result.reraId,
        summary: `Synced RERA dossier ${result.reraId} (${result.changesCount} change${result.changesCount === 1 ? '' : 's'})`,
        meta: {
          status: result.status,
          changesCount: result.changesCount,
          snapshotCount: result.snapshotCount,
          capturedAt: result.capturedAt,
          source: parsed.data.source,
        },
      })
    }

    return NextResponse.json(
      { result },
      { status: result.status === 'promoted' ? 201 : 200, headers: noStore() },
    )
  } catch (err) {
    console.error('[admin/rera/ingest] ingest error:', err)
    Sentry.captureException(err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to ingest RERA snapshot' },
      { status: 500, headers: noStore() },
    )
  }
}
