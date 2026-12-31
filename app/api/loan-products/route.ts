import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { getActiveBankProducts } from '@/services/loan-products'
import { PRODUCT_TYPES } from '@/lib/loan-product-schema'
import type { ProductType } from '@/lib/bank-schema'
import { publicCache } from '@/lib/cache-control'
import { jsonWithEtag } from '@/lib/http-etag'
import { checkRateLimit, getClientIp, publicReadLimiter } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'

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
    const rawType = new URL(request.url).searchParams.get('type')
    let productType: ProductType | 'all' = 'home_loan'
    if (rawType === 'all') {
      productType = 'all'
    } else if (rawType && (PRODUCT_TYPES as readonly string[]).includes(rawType)) {
      productType = rawType as ProductType
    }

    const products = productType === 'home_loan'
      ? await getActiveBankProducts()
      : await getActiveBankProducts(productType)
    if (products.length === 0) {
      logger.warn('[api/loan-products] No active loan products loaded')
    }
    return jsonWithEtag(
      request,
      { products },
      { headers: publicCache({ sMaxAge: 300, staleWhileRevalidate: 3600 }) },
    )
  } catch (err) {
    logger.error('[api/loan-products] read error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to load loan products' }, { status: 500 })
  }
}
