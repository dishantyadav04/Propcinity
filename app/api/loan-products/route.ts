import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { getActiveBankProducts } from '@/services/loan-products'
import { publicCache } from '@/lib/cache-control'
import { checkRateLimit, getClientIp, publicReadLimiter } from '@/lib/rate-limit'

/**
 * GET /api/loan-products
 * Public, read-only. Returns active home-loan products from active banks.
 */
export async function GET(request: NextRequest) {
  const { limited, retryAfter } = await checkRateLimit(
    publicReadLimiter,
    `loan-products:${getClientIp(request)}`,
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

  try {
    const products = await getActiveBankProducts()
    if (products.length === 0) {
      console.warn('[api/loan-products] No active loan products loaded')
    }
    return NextResponse.json(
      { products },
      { headers: publicCache({ sMaxAge: 300, staleWhileRevalidate: 3600 }) },
    )
  } catch (err) {
    console.error('[api/loan-products] read error:', err)
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to load loan products' }, { status: 500 })
  }
}
