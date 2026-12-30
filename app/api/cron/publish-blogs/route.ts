import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { verifyCronAuthorization } from '@/lib/cron-auth'

export async function GET(request: NextRequest) {
  if (!verifyCronAuthorization(request.headers.get('authorization'))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'DB unavailable' }, { status: 500 })

  const { data, error } = await supabase.rpc('publish_due_blogs')

  if (error) {
    console.error('[cron/publish-blogs] DB error:', error)
    return NextResponse.json({ error: 'Failed to publish scheduled blogs' }, { status: 500 })
  }

  if (data && data.length > 0) {
    revalidatePath('/blogs')
    revalidatePath('/sitemap.xml')
    for (const b of data) revalidatePath(`/blogs/${b.slug}`)
  }

  return NextResponse.json({ published: data?.length ?? 0, items: data })
}
