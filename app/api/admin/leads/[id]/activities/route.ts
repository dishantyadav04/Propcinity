import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { getActor, leadActivitySchema, mutateLead } from '@/lib/lead-crm'
import { auditLeadName, logAdminAction } from '@/lib/admin-audit-server'
import { logger } from '@/lib/logger'

const UUID = z.string().uuid()

type RouteContext = { params: Promise<{ id: string }> }

export async function POST(req: NextRequest, context: RouteContext) {
  if (!await isAdminAuthenticated(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await context.params
  if (!UUID.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
  }

  const body = await req.json().catch(() => null)
  const parsed = leadActivitySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid activity' }, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  try {
    const actor = await getActor(req, supabase)
    const result = await mutateLead({
      supabase,
      leadId: id,
      activity: parsed.data,
      actor,
    })

    await logAdminAction(req, {
      action: 'lead.activity_logged',
      entityType: 'lead',
      entityId: id,
      summary: `Logged ${parsed.data.type.replace(/_/g, ' ')} for ${auditLeadName(result.lead)}`,
      meta: {
        type: parsed.data.type,
        outcome: parsed.data.outcome ?? null,
        autoAdvanced: result.autoAdvanced,
      },
    }, actor)

    return NextResponse.json(result, { headers: noStore() })
  } catch (error) {
    logger.error('[admin/leads/:id/activities] error:', { detail: error })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }
}
