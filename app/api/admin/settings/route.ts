import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { logAdminAction } from '@/lib/admin-audit-server'

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

const ALLOWED_SETTINGS_KEYS = new Set([
  'maintenance_mode',
  'featured_project_id',
  'lead_alert_email',
  'lead_notification_email',
  'contact_phone',
  'site_tagline',
])

const settingSchema = z.object({
  key: z.string().trim().min(1).max(100),
  value: z.union([z.string().max(2000), z.number()]),
})

export async function GET(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) return unauth()

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'DB not configured' }, { status: 500 })

  const { data, error } = await supabase
    .from('admin_settings')
    .select('*')

  if (error) return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 })

  const settings: Record<string, unknown> = {}
  for (const row of data || []) {
    settings[row.key] = row.value
  }

  return NextResponse.json({ settings })
}

export async function PUT(request: NextRequest) {
  if (!await isAdminAuthenticated(request)) return unauth()

  const body = await request.json().catch(() => null)
  const parsed = settingSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid setting' }, { status: 400 })
  }

  if (!ALLOWED_SETTINGS_KEYS.has(parsed.data.key)) {
    console.error('[admin/settings] Invalid settings key attempted:', parsed.data.key)
    return NextResponse.json({ error: 'Invalid settings key' }, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'DB not configured' }, { status: 500 })

  const { error } = await supabase
    .from('admin_settings')
    .upsert({
      key: parsed.data.key,
      value: parsed.data.value,
      updated_at: new Date().toISOString(),
    })

  if (error) {
    console.error('[admin/settings] upsert error:', error)
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }

  await logAdminAction(request, {
    action: 'setting.updated',
    entityType: 'setting',
    entityId: parsed.data.key,
    summary: `Updated setting ${parsed.data.key}`,
    meta: { key: parsed.data.key, value: parsed.data.value },
  })

  return NextResponse.json({ success: true })
}
