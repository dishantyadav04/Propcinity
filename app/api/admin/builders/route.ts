import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { cleanupRemovedR2Files } from '@/lib/r2'
import { builderSchema } from '@/lib/builder-schema'
import { noStore } from '@/lib/cache-control'
import { invalidateCache } from '@/lib/server-cache'
import { builderCacheKeys } from '@/lib/cache-keys'
import { logAdminAction } from '@/lib/admin-audit-server'
import { shallowDiff } from '@/lib/audit'
import { logger } from '@/lib/logger'

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

async function invalidateBuilder(id?: string) {
  await Promise.all(builderCacheKeys(id).map(invalidateCache))
}

export async function GET(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) return unauth()
  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })
  const { data, error } = await supabase
    .from('builders')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) {
    logger.error('[admin/builders] DB error:', { detail: error })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }
  return NextResponse.json({ builders: data }, { headers: noStore() })
}

export async function POST(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) return unauth()
  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })

  const parsedBody = builderSchema.safeParse(body)
  if (!parsedBody.success) {
    const includeDetails = process.env.NODE_ENV !== 'production' || process.env.ADMIN_DEBUG === 'true'
    const payload: Record<string, unknown> = { error: 'Invalid builder payload' }
    if (includeDetails) payload.details = parsedBody.error.flatten()
    logger.warn('[admin/builders] Validation failed:', { detail: includeDetails ? JSON.stringify(payload.details) : '(suppressed)' })
    return NextResponse.json(payload, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { data, error } = await supabase
    .from('builders')
    .insert({
      ...parsedBody.data,
    })
    .select()
    .single()

  if (error) {
    logger.error('[admin/builders] DB error:', { detail: error })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }
  await invalidateBuilder(data.id)
  await logAdminAction(req, {
    action: 'builder.created',
    entityType: 'builder',
    entityId: data.id,
    summary: `Created builder ${data.name}`,
    meta: { slug: data.slug ?? null },
    diff: shallowDiff(null, parsedBody.data as Record<string, unknown>),
  })
  return NextResponse.json({ builder: data })
}

export async function PUT(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) return unauth()
  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })

  const parsedBody = builderSchema.safeParse(body)
  if (!parsedBody.success) {
    const includeDetails = process.env.NODE_ENV !== 'production' || process.env.ADMIN_DEBUG === 'true'
    const payload: Record<string, unknown> = { error: 'Invalid builder payload' }
    if (includeDetails) payload.details = parsedBody.error.flatten()
    logger.warn('[admin/builders] Validation failed (PUT):', { detail: includeDetails ? JSON.stringify(payload.details) : '(suppressed)' })
    return NextResponse.json(payload, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  // 1. Fetch the current row before overwriting (logo + audit diff)
  const { data: existing } = await supabase
    .from('builders')
    .select('*')
    .eq('id', id)
    .single()

  // 2. Write the update
  const { data, error } = await supabase
    .from('builders')
    .update({
      ...parsedBody.data,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select()
    .single()

  if (error) {
    logger.error('[admin/builders] DB error:', { detail: error })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  // 3. Delete orphaned R2 logo if it changed (fire-and-forget)
  if (existing) {
    cleanupRemovedR2Files(
      [existing.logo_url],
      [parsedBody.data.logo_url ?? null]
    ).catch(() => {})
  }

  await invalidateBuilder(id)
  await logAdminAction(req, {
    action: 'builder.updated',
    entityType: 'builder',
    entityId: id,
    summary: `Updated builder ${data.name}`,
    meta: { slug: data.slug ?? null },
    diff: shallowDiff(
      existing
        ? Object.fromEntries(
            Object.keys(parsedBody.data).map((key) => [key, existing[key as keyof typeof existing]]),
          )
        : null,
      parsedBody.data as Record<string, unknown>,
    ),
  })
  return NextResponse.json({ builder: data })
}

export async function DELETE(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) return unauth()
  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })
  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { data: existing } = await supabase
    .from('builders')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { error } = await supabase.from('builders').delete().eq('id', id)
  if (error) {
    logger.error('[admin/builders] DB error:', { detail: error })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }
  await invalidateBuilder(id)
  await logAdminAction(req, {
    action: 'builder.deleted',
    entityType: 'builder',
    entityId: id,
    summary: `Deleted builder ${existing?.name ?? id}`,
    diff: shallowDiff(
      {
        name: existing?.name ?? null,
        slug: existing?.slug ?? null,
      },
      null,
    ),
  })
  return NextResponse.json({ success: true })
}
