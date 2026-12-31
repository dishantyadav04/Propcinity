import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { auditQuerySchema, auditSearchTerm } from '@/lib/admin-audit'
import { logger } from '@/lib/logger'

export async function GET(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const raw: Record<string, string> = {}
  new URL(request.url).searchParams.forEach((value, key) => {
    if (value !== '') raw[key] = value
  })

  const parsed = auditQuerySchema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid activity filters' }, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { page, limit, entity, actor, q } = parsed.data
  const from = (page - 1) * limit

  let query = supabase
    .from('admin_audit_log')
    .select('*', { count: 'exact' })

  if (entity) query = query.eq('entity_type', entity)
  if (actor === 'none') query = query.is('actor_id', null)
  else if (actor) query = query.eq('actor_id', actor)

  const term = q ? auditSearchTerm(q) : ''
  if (term) {
    const pattern = `%${term}%`
    query = query.or(
      `summary.ilike.${pattern},actor_name.ilike.${pattern},action.ilike.${pattern}`,
    )
  }

  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .range(from, from + limit - 1)

  if (error) {
    logger.error('[admin/activity] query error:', { detail: error })
    if (error.code === '42P01' || error.code === 'PGRST205') {
      return NextResponse.json(
        { error: 'Activity log is not set up yet. Apply the admin audit migration.' },
        { status: 503, headers: noStore() },
      )
    }
    return NextResponse.json(
      { error: 'Database operation failed' },
      { status: 500, headers: noStore() },
    )
  }

  return NextResponse.json(
    {
      entries: data ?? [],
      total: count ?? 0,
      page,
      limit,
    },
    { headers: noStore() },
  )
}
