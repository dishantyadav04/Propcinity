import { NextRequest, NextResponse } from 'next/server'
import { getSiteSettings } from '@/services/site-settings'
import { publicCache } from '@/lib/cache-control'
import { checkRateLimit, getClientIp, publicReadLimiter } from '@/lib/rate-limit'

/** GET /api/site-settings — public, rate-limited, returns sanitized settings merged over safe defaults. */
export async function GET(request: NextRequest) {
  const { limited, retryAfter } = await checkRateLimit(
    publicReadLimiter,
    `site-settings:${getClientIp(request)}`,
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

  const settings = await getSiteSettings()
  return NextResponse.json(
    { settings },
    { headers: publicCache({ sMaxAge: 300, staleWhileRevalidate: 3600 }) },
  )
}
