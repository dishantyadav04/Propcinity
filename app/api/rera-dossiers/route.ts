import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { getReraDossiersByIds } from '@/services/rera-dossiers'
import { isSnapshotFresh } from '@/lib/rera/snapshot-freshness'
import { scheduleReraPrewarm } from '@/lib/rera/auto-prewarm'
import { noStore, publicCache } from '@/lib/cache-control'
import { checkRateLimit, getClientIp, publicReadLimiter } from '@/lib/rate-limit'

/**
 * GET /api/rera-dossiers?ids=P52100000001,P52100000002
 * Public, read-only. Returns stored MahaRERA dossiers keyed by normalized RERA ID.
 */
export async function GET(request: NextRequest) {
  const { limited, retryAfter } = await checkRateLimit(
    publicReadLimiter,
    `rera-dossiers:${getClientIp(request)}`,
  )
  if (limited) {
    return NextResponse.json(
      { error: 'Too many requests' },
      {
        status: 429,
        headers: retryAfter ? { 'Retry-After': String(retryAfter) } : undefined,
      },
    )
  }

  const params = new URL(request.url).searchParams
  const rawIdsParam = params.get('ids') ?? params.get('reraId') ?? ''
  const rawIds = rawIdsParam
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  if (rawIds.length === 0) {
    return NextResponse.json(
      { dossiers: {} },
      { headers: publicCache({ sMaxAge: 300, staleWhileRevalidate: 3600 }) },
    )
  }

  try {
    const dossiers = await getReraDossiersByIds(rawIds)
    const foundCount = Object.keys(dossiers).length

    // Silently refresh any stale stored dossiers (>7 days old or partial) in the
    // background so data stays current without requiring manual admin fetches.
    const staleIds = Object.entries(dossiers)
      .filter(([, d]) => !isSnapshotFresh(d.lastSyncedAt, Date.now(), d.fieldCompleteness))
      .map(([id]) => id)
    if (staleIds.length > 0) {
      scheduleReraPrewarm(staleIds, { refreshStale: true })
    }

    // Do not CDN-cache empty or partial misses for up to an hour — otherwise
    // a newly live-synced MahaRERA dossier stays hidden behind a stale `{}` response.
    const cacheHeaders =
      foundCount > 0 && foundCount >= Math.min(rawIds.length, 12)
        ? publicCache({ sMaxAge: 300, staleWhileRevalidate: 3600 })
        : noStore()
    return NextResponse.json({ dossiers }, { headers: cacheHeaders })
  } catch (err) {
    console.error('[api/rera-dossiers] read error:', err)
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to load RERA dossiers' }, { status: 500 })
  }
}
