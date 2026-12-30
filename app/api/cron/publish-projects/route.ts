import { NextRequest, NextResponse } from 'next/server'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { invalidateProject } from '@/lib/cache-invalidation'
import { refreshDueReraDossiers } from '@/lib/rera/cron-refresh'

export const maxDuration = 60
export const dynamic = 'force-dynamic'

/**
 * Daily scheduled publishing. Vercel calls this with `Authorization: Bearer
 * $CRON_SECRET`. Projects with a due `publish_at` become visible and the
 * schedule is cleared so the row is not picked up again. Also pre-warms a
 * daily batch of due MahaRERA dossiers to keep lookups fast.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET
  const authHeader = request.headers.get('authorization')
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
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

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  for (const project of data ?? []) {
    await invalidateProject(project.slug)
  }

  let reraRefresh: Awaited<ReturnType<typeof refreshDueReraDossiers>> | { error: string }
  try {
    reraRefresh = await refreshDueReraDossiers()
  } catch (error) {
    console.error('[cron/publish-projects] RERA pre-warm failed:', error)
    reraRefresh = { error: error instanceof Error ? error.message : 'RERA pre-warm failed' }
  }

  return NextResponse.json({ published: data?.length ?? 0, items: data, reraRefresh })
}
