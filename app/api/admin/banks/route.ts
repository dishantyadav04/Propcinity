import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { noStore } from '@/lib/cache-control'
import { invalidateCache } from '@/lib/server-cache'
import { loanCacheKeys } from '@/lib/cache-keys'
import { logAdminAction } from '@/lib/admin-audit-server'
import { shallowDiff } from '@/lib/audit'
import { bankCreateSchema, bankUpdateSchema, uuidParamSchema } from '@/lib/bank-schema'
import {
  DuplicateRecordError,
  adminCreateBank,
  adminDeleteBank,
  adminListBanksWithProducts,
  adminUpdateBank,
} from '@/services/loan-products'
import { logger } from '@/lib/logger'

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })

/** GET /api/admin/banks — list all banks with their loan products */
export async function GET(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) return unauth()
  try {
    const banks = await adminListBanksWithProducts()
    return NextResponse.json({ banks }, { headers: noStore() })
  } catch (err) {
    logger.error('[admin/banks] list error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to load banks' }, { status: 500, headers: noStore() })
  }
}

/** POST /api/admin/banks — create a bank */
export async function POST(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) return unauth()
  const body = await request.json().catch(() => null)
  const parsed = bankCreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid bank payload', issues: parsed.error.flatten() },
      { status: 400, headers: noStore() },
    )
  }

  try {
    const bank = await adminCreateBank(parsed.data)
    await Promise.all(loanCacheKeys().map((key) => invalidateCache(key)))
    await logAdminAction(request, {
      action: 'bank.created',
      entityType: 'bank',
      entityId: bank.id,
      summary: `Created bank ${bank.name}`,
      meta: { slug: bank.slug, aliasesCount: bank.aliases.length, isActive: bank.is_active },
      diff: shallowDiff(null, {
        slug: bank.slug,
        aliases: bank.aliases,
        logo_url: bank.logo_url,
        is_active: bank.is_active,
      }),
    })
    return NextResponse.json({ bank }, { status: 201, headers: noStore() })
  } catch (err) {
    if (err instanceof DuplicateRecordError) {
      return NextResponse.json({ error: err.message }, { status: 409, headers: noStore() })
    }
    logger.error('[admin/banks] create error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to create bank' }, { status: 500, headers: noStore() })
  }
}

/** PATCH /api/admin/banks?id=<uuid> — update a bank */
export async function PATCH(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) return unauth()
  const idParam = new URL(request.url).searchParams.get('id')
  const idParsed = uuidParamSchema.safeParse(idParam)
  if (!idParsed.success) {
    return NextResponse.json({ error: 'Valid id is required' }, { status: 400, headers: noStore() })
  }

  const body = await request.json().catch(() => null)
  const parsed = bankUpdateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid bank update', issues: parsed.error.flatten() },
      { status: 400, headers: noStore() },
    )
  }

  try {
    const bank = await adminUpdateBank(idParsed.data, parsed.data)
    await Promise.all(loanCacheKeys().map((key) => invalidateCache(key)))
    await logAdminAction(request, {
      action: 'bank.updated',
      entityType: 'bank',
      entityId: bank.id,
      summary: `Updated bank ${bank.name}`,
      meta: { fields: Object.keys(parsed.data) },
    })
    return NextResponse.json({ bank }, { headers: noStore() })
  } catch (err) {
    if (err instanceof DuplicateRecordError) {
      return NextResponse.json({ error: err.message }, { status: 409, headers: noStore() })
    }
    logger.error('[admin/banks] update error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to update bank' }, { status: 500, headers: noStore() })
  }
}

/** DELETE /api/admin/banks?id=<uuid> — delete a bank and its loan products */
export async function DELETE(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) return unauth()
  const idParam = new URL(request.url).searchParams.get('id')
  const idParsed = uuidParamSchema.safeParse(idParam)
  if (!idParsed.success) {
    return NextResponse.json({ error: 'Valid id is required' }, { status: 400, headers: noStore() })
  }

  try {
    await adminDeleteBank(idParsed.data)
    await Promise.all(loanCacheKeys().map((key) => invalidateCache(key)))
    await logAdminAction(request, {
      action: 'bank.deleted',
      entityType: 'bank',
      entityId: idParsed.data,
      summary: 'Deleted bank and its loan products',
    })
    return NextResponse.json({ success: true }, { headers: noStore() })
  } catch (err) {
    logger.error('[admin/banks] delete error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to delete bank' }, { status: 500, headers: noStore() })
  }
}
