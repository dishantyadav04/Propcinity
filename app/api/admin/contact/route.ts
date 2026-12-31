import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { logger } from '@/lib/logger'
import { sanitizePostgrestSearch } from '@/lib/postgrest-sanitize'

export async function GET(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { searchParams } = new URL(req.url)
  const search = sanitizePostgrestSearch(searchParams.get('search'))
  const status = searchParams.get('status') || ''

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  let query = supabase
    .from('contact_messages')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })

  if (search) query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%`)
  if (status) query = query.eq('status', status)

  const { data, count, error } = await query
  if (error) {
    logger.error('[admin/contact] DB error:', { detail: error })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  return NextResponse.json({ messages: data, total: count })
}

export async function PATCH(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 })

  const parsed = z
    .object({ status: z.enum(['new', 'read', 'replied']) })
    .safeParse(await req.json().catch(() => null))
  if (!parsed.success || !z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  let update = supabase.from('contact_messages').update({ status: parsed.data.status }).eq('id', id)
  // Auto-"read" on expand must never downgrade a message that was already replied to.
  if (parsed.data.status === 'read') update = update.eq('status', 'new')
  const { error } = await update

  if (error) {
    logger.error('[admin/contact] DB error:', { detail: error })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }
  return NextResponse.json({ success: true })
}
