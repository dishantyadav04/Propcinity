import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { getReraDossiersByIds } from '@/services/rera-dossiers'
import { publicCache } from '@/lib/cache-control'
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
    return NextResponse.json(
      { dossiers },
      { headers: publicCache({ sMaxAge: 300, staleWhileRevalidate: 3600 }) },
    )
  } catch (err) {
    console.error('[api/rera-dossiers] read error:', err)
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to load RERA dossiers' }, { status: 500 })
  }
}
