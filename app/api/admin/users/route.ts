import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { logAdminAction } from '@/lib/admin-audit-server'
import { deleteAccount } from '@/lib/account-deletion'
import { logger } from '@/lib/logger'

export async function GET(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  // Query actual registered users
  const { data: profiles, error: profileError } = await supabase
    .from('user_profiles')
    .select('*')
    .order('created_at', { ascending: false })

  if (profileError) {
    logger.error('[admin/users] profiles error:', { detail: profileError })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  // Merge in intent data (onboarding answers) by user_id
  const { data: intents } = await supabase
    .from('user_intents')
    .select('*')

  type AdminUserIntentRow = {
    user_id: string
    city?: string | null
    purpose?: string | null
    timeline?: string | null
    budget_min?: number | null
    budget_max?: number | null
    bhk_types?: string[] | null
    [key: string]: unknown
  }
  const intentsMap = new Map<string, AdminUserIntentRow>(
    ((intents as AdminUserIntentRow[] | null) || []).map((i) => [i.user_id, i])
  )

  const merged = ((profiles as Array<{ id: string; [key: string]: unknown }> | null) || []).map((p) => ({
    ...p,
    intent: intentsMap.get(p.id) || null,
    location: intentsMap.get(p.id)?.city || null,
    purpose: intentsMap.get(p.id)?.purpose || null,
    timeline: intentsMap.get(p.id)?.timeline || null,
    budget: intentsMap.get(p.id)
      ? { min: intentsMap.get(p.id)?.budget_min, max: intentsMap.get(p.id)?.budget_max }
      : null,
    property_types: intentsMap.get(p.id)?.bhk_types || [],
  }))

  return NextResponse.json({ users: merged })
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function DELETE(req: NextRequest) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const body = await req.json().catch(() => ({}))
  const ids: string[] = Array.isArray(body.ids)
    ? body.ids.filter((id: unknown): id is string => typeof id === 'string' && UUID_RE.test(id))
    : []
  if (ids.length === 0 || ids.length > 50) {
    return NextResponse.json({ error: 'Provide 1–50 valid user ids' }, { status: 400 })
  }

  const failed: string[] = []
  const anonymized: Record<string, number> = {}
  for (const id of ids) {
    try {
      const result = await deleteAccount(supabase, id)
      anonymized[id] = result.leadsAnonymized
      if (!result.posthog.ok && !result.posthog.skipped) {
        logger.warn('[admin/users] posthog delete failed', { details: [id, result.posthog.error] })
      }
    } catch (error) {
      logger.error('[admin/users] delete failed', { details: [id, error instanceof Error ? error.message : error] })
      failed.push(id)
    }
  }

  const deleted = ids.length - failed.length
  await logAdminAction(req, {
    action: 'user.deleted',
    entityType: 'user',
    entityId: ids.length === 1 ? ids[0] : null,
    summary: `Deleted ${deleted} user${deleted === 1 ? '' : 's'}${failed.length > 0 ? ` (${failed.length} failed)` : ''}`,
    meta: { userIds: ids, failed, anonymizedLeads: anonymized },
  })

  return NextResponse.json({ deleted, failed })
}