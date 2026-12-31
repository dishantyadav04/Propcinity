import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { noStore } from '@/lib/cache-control'
import { invalidateCache } from '@/lib/server-cache'
import { loanCacheKeys } from '@/lib/cache-keys'
import { logAdminAction } from '@/lib/admin-audit-server'
import { shallowDiff } from '@/lib/audit'
import { loanProductSchema } from '@/lib/loan-product-schema'
import { uuidParamSchema } from '@/lib/bank-schema'
import {
  DuplicateRecordError,
  adminCreateLoanProduct,
  adminDeleteLoanProduct,
  adminListLoanProducts,
  adminUpdateLoanProduct,
} from '@/services/loan-products'
import { logger } from '@/lib/logger'

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })

/** GET /api/admin/loan-products — list loan products (optionally filtered by ?bank_id=<uuid>) */
export async function GET(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) return unauth()
  const bankIdParam = new URL(request.url).searchParams.get('bank_id')
  if (bankIdParam != null) {
    const parsed = uuidParamSchema.safeParse(bankIdParam)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid bank_id' }, { status: 400, headers: noStore() })
    }
  }

  try {
    const products = await adminListLoanProducts(bankIdParam ?? undefined)
    return NextResponse.json({ products }, { headers: noStore() })
  } catch (err) {
    logger.error('[admin/loan-products] list error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to load loan products' }, { status: 500, headers: noStore() })
  }
}

/** POST /api/admin/loan-products — create a loan product */
export async function POST(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) return unauth()
  const body = await request.json().catch(() => null)
  const parsed = loanProductSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid loan product payload', issues: parsed.error.flatten() },
      { status: 400, headers: noStore() },
    )
  }

  try {
    const product = await adminCreateLoanProduct(parsed.data)
    await Promise.all(loanCacheKeys().map((key) => invalidateCache(key)))
    await logAdminAction(request, {
      action: 'loan_product.created',
      entityType: 'loan_product',
      entityId: product.id,
      summary: `Created ${product.product_type} product (as of ${product.rate_as_of})`,
      meta: { bankId: product.bank_id, productType: product.product_type, rateAsOf: product.rate_as_of },
      diff: shallowDiff(null, {
        bank_id: product.bank_id,
        product_type: product.product_type,
        processing_fee_pct: product.processing_fee_pct,
        rate_as_of: product.rate_as_of,
        is_active: product.is_active,
      }),
    })
    return NextResponse.json({ product }, { status: 201, headers: noStore() })
  } catch (err) {
    if (err instanceof DuplicateRecordError) {
      return NextResponse.json({ error: err.message }, { status: 409, headers: noStore() })
    }
    logger.error('[admin/loan-products] create error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to create loan product' }, { status: 500, headers: noStore() })
  }
}

/** PATCH /api/admin/loan-products?id=<uuid> — update a loan product */
export async function PATCH(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) return unauth()
  const idParam = new URL(request.url).searchParams.get('id')
  const idParsed = uuidParamSchema.safeParse(idParam)
  if (!idParsed.success) {
    return NextResponse.json({ error: 'Valid id is required' }, { status: 400, headers: noStore() })
  }

  const body = await request.json().catch(() => null)
  const parsed = loanProductSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid loan product payload', issues: parsed.error.flatten() },
      { status: 400, headers: noStore() },
    )
  }

  try {
    const product = await adminUpdateLoanProduct(idParsed.data, parsed.data)
    await Promise.all(loanCacheKeys().map((key) => invalidateCache(key)))
    await logAdminAction(request, {
      action: 'loan_product.updated',
      entityType: 'loan_product',
      entityId: product.id,
      summary: `Updated ${product.product_type} product (as of ${product.rate_as_of})`,
      meta: { bankId: product.bank_id, productType: product.product_type, rateAsOf: product.rate_as_of },
    })
    return NextResponse.json({ product }, { headers: noStore() })
  } catch (err) {
    if (err instanceof DuplicateRecordError) {
      return NextResponse.json({ error: err.message }, { status: 409, headers: noStore() })
    }
    logger.error('[admin/loan-products] update error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to update loan product' }, { status: 500, headers: noStore() })
  }
}

/** DELETE /api/admin/loan-products?id=<uuid> — delete a loan product */
export async function DELETE(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) return unauth()
  const idParam = new URL(request.url).searchParams.get('id')
  const idParsed = uuidParamSchema.safeParse(idParam)
  if (!idParsed.success) {
    return NextResponse.json({ error: 'Valid id is required' }, { status: 400, headers: noStore() })
  }

  try {
    await adminDeleteLoanProduct(idParsed.data)
    await Promise.all(loanCacheKeys().map((key) => invalidateCache(key)))
    await logAdminAction(request, {
      action: 'loan_product.deleted',
      entityType: 'loan_product',
      entityId: idParsed.data,
      summary: 'Deleted loan product',
    })
    return NextResponse.json({ success: true }, { headers: noStore() })
  } catch (err) {
    logger.error('[admin/loan-products] delete error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to delete loan product' }, { status: 500, headers: noStore() })
  }
}
