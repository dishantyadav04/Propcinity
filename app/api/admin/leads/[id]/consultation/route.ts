import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { getActor, mutateConsultation, LeadConflictError } from '@/lib/lead-crm'
import { consultationActionSchema } from '@/lib/lead-consultation'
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
  const parsed = consultationActionSchema.safeParse(body)
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Invalid consultation update'
    return NextResponse.json({ error: message }, { status: 400 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  try {
    const actor = await getActor(req, supabase)
    const result = await mutateConsultation({
      supabase,
      leadId: id,
      action: parsed.data,
      actor,
    })

    const cancelled = parsed.data.action === 'cancel'
    await logAdminAction(req, {
      action: cancelled ? 'lead.consultation_cancelled' : 'lead.consultation_rescheduled',
      entityType: 'lead',
      entityId: id,
      summary: cancelled
        ? `Cancelled consultation for ${auditLeadName(result.lead)}`
        : `Rescheduled consultation for ${auditLeadName(result.lead)}`,
      meta: { action: parsed.data },
    }, actor)

    return NextResponse.json(result, { headers: noStore() })
  } catch (error) {
    if (error instanceof LeadConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 })
    }
    if (error instanceof Error && (
      error.message.startsWith('This lead is closed') ||
      error.message.startsWith('This consultation is already cancelled')
    )) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    logger.error('[admin/leads/:id/consultation] error:', { detail: error })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500 })
  }
}
