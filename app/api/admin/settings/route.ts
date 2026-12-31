import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { noStore } from '@/lib/cache-control'
import { logAdminAction } from '@/lib/admin-audit-server'
import { siteSettingsPatchSchema } from '@/lib/site-settings-schema'
import { adminUpdateSiteSettings, getSiteSettings } from '@/services/site-settings'
import { logger } from '@/lib/logger'

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })

/** GET /api/admin/settings — admin-authenticated settings read */
export async function GET(request: NextRequest) {
  if (!(await isAdminAuthenticated(request))) return unauth()

  try {
    const settings = await getSiteSettings()
    return NextResponse.json({ settings }, { headers: noStore() })
  } catch (err) {
    logger.error('[admin/settings] get error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to load settings' }, { status: 500, headers: noStore() })
  }
}

/** PUT /api/admin/settings — admin-authenticated settings update with Zod validation & HTML sanitization */
export async function PUT(request: NextRequest) {
  if (!(await isAdminAuthenticated(request))) return unauth()

  const body = await request.json().catch(() => null)
  const parsed = siteSettingsPatchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid settings payload', issues: parsed.error.flatten() },
      { status: 400, headers: noStore() },
    )
  }

  try {
    const settings = await adminUpdateSiteSettings(parsed.data)
    const sections = Object.keys(parsed.data)
    await logAdminAction(request, {
      action: 'setting.updated',
      entityType: 'setting',
      entityId: sections.join(','),
      summary: `Updated site settings (${sections.join(', ')})`,
      meta: { sections },
    })
    return NextResponse.json({ settings }, { headers: noStore() })
  } catch (err) {
    logger.error('[admin/settings] update error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json({ error: 'Failed to save settings' }, { status: 500, headers: noStore() })
  }
}
