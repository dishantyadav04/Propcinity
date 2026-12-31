import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { getReraDossiersByIds } from '@/services/rera-dossiers'
import { isWebsiteProjectReraFresh } from '@/lib/rera/snapshot-freshness'
import { scheduleReraPrewarm } from '@/lib/rera/auto-prewarm'
import { normalizeReraId } from '@/lib/rera/capture-format'
import { noStore, publicCache } from '@/lib/cache-control'
import { checkRateLimit, getClientIp, publicReadLimiter } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'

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
    const normalizedRequested = Array.from(
      new Set(rawIds.map((id) => normalizeReraId(id)).filter((id): id is string => id !== null)),
    ).slice(0, 12)
    const foundCount = Object.keys(dossiers).length

    // Website property 1-day (24h) crowd-powered refresh policy:
    // if a visitor views a project whose stored MahaRERA dossier is missing or >= 1 day old
    // (or partial >= 30m), silently fetch fresh data in the background and update Supabase.
    const idsToRefresh = normalizedRequested.filter((id) => {
      const stored = dossiers[id]
      if (!stored) return true
      return !isWebsiteProjectReraFresh(stored.lastSyncedAt, Date.now(), stored.fieldCompleteness)
    })
    if (idsToRefresh.length > 0) {
      scheduleReraPrewarm(idsToRefresh, { refreshStale: true })
    }

    // Do not CDN-cache empty or partial misses for up to an hour — otherwise
    // a newly live-synced MahaRERA dossier stays hidden behind a stale `{}` response.
    const cacheHeaders =
      foundCount > 0 && foundCount >= normalizedRequested.length
        ? publicCache({ sMaxAge: 300, staleWhileRevalidate: 3600 })
        : noStore()
    return NextResponse.json({ dossiers }, { headers: cacheHeaders })
  } catch (err) {
    logger.error('[api/rera-dossiers] read error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to load RERA dossiers' }, { status: 500 })
  }
}
