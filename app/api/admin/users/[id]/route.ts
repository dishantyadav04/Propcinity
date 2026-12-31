import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { logger } from '@/lib/logger'

const idSchema = z.string().uuid()

type ProjectRef = { name?: string; slug?: string; location?: string; city?: string } | null

function projectRef(value: unknown): ProjectRef {
  if (Array.isArray(value)) return (value[0] as ProjectRef) ?? null
  return (value as ProjectRef) ?? null
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!await isAdminAuthenticated(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  if (!idSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  try {
    const [profile, intent, leads, saved, picks, chats] = await Promise.all([
      supabase.from('user_profiles').select('*').eq('id', id).maybeSingle(),
      supabase.from('user_intents').select('*').eq('user_id', id).maybeSingle(),
      supabase
        .from('leads')
        .select('id, name, phone, email, status, created_at, next_follow_up_at, project_id, projects(name, slug)')
        .eq('user_id', id)
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('saved_projects')
        .select('project_id, saved_at, projects(name, slug, location, city)')
        .eq('user_id', id)
        .order('saved_at', { ascending: false })
        .limit(50),
      supabase
        .from('user_dashboard_picks')
        .select('curated_ids, rejected_ids, updated_at')
        .eq('user_id', id)
        .maybeSingle(),
      supabase
        .from('ai_chat_messages')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', id),
    ])

    if (profile.error) {
      logger.error('[admin/users/[id]] profile error:', { detail: profile.error.message })
      return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
    }
    if (!profile.data) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    return NextResponse.json(
      {
        user: profile.data,
        intent: intent.data ?? null,
        leads: (leads.data ?? []).map((lead: Record<string, unknown>) => ({
          ...lead,
          project: projectRef(lead.projects),
        })),
        saved: (saved.data ?? []).map((row: Record<string, unknown>) => ({
          ...row,
          project: projectRef(row.projects),
        })),
        picks: picks.data
          ? {
              curated: (picks.data.curated_ids ?? []).length,
              rejected: (picks.data.rejected_ids ?? []).length,
              updatedAt: picks.data.updated_at,
            }
          : null,
        chats: chats.count ?? 0,
      },
      { headers: noStore() }
    )
  } catch (err) {
    logger.error('[GET /api/admin/users/[id]]', { detail: err })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }
}
