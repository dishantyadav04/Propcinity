import { createHash, timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { invalidateProject } from '@/lib/cache-invalidation'

function isValidBearer(authHeader: string | null, secret: string | undefined): boolean {
  if (!secret || !authHeader) return false
  const expected = createHash('sha256').update(`Bearer ${secret}`).digest()
  const provided = createHash('sha256').update(authHeader).digest()
  return timingSafeEqual(expected, provided)
}

/**
 * Daily scheduled publishing. Vercel calls this with `Authorization: Bearer
 * $CRON_SECRET`. Projects with a due `publish_at` become visible and the
 * schedule is cleared so the row is not picked up again.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET
  const authHeader = request.headers.get('authorization')
  if (!isValidBearer(authHeader, cronSecret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'DB unavailable' }, { status: 500 })

  const now = new Date().toISOString()

  const { data, error } = await supabase
    .from('projects')
    .update({ is_published: true, publish_at: null })
    .eq('is_published', false)
    .not('publish_at', 'is', null)
    .lte('publish_at', now)
    .select('id, slug')

  if (error) {
    console.error('[cron/publish-projects] DB error:', error)
    return NextResponse.json({ error: 'Failed to publish scheduled projects' }, { status: 500 })
  }

  for (const project of data ?? []) {
    await invalidateProject(project.slug)
  }

  return NextResponse.json({ published: data?.length ?? 0, items: data })
}
