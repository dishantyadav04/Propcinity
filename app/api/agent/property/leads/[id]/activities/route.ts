import { NextRequest, NextResponse } from 'next/server'
import { requireAgentSession } from '@/lib/agent-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import {
  LeadConflictError,
  leadActivitySchema,
  mutateLead,
} from '@/lib/lead-crm'
import { uuidParamSchema } from '@/lib/bank-schema'
import { logger } from '@/lib/logger'

type RouteContext = { params: Promise<{ id: string }> }

/**
 * POST /api/agent/property/leads/[id]/activities
 * Logs a call, WhatsApp, email, note, follow-up, or site visit against a
 * property lead assigned to the signed-in agent.
 */
export async function POST(request: NextRequest, context: RouteContext) {
  const agent = await requireAgentSession(request, 'property')
  if (!agent) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })
  }

  const { id } = await context.params
  const parsedId = uuidParamSchema.safeParse(id)
  if (!parsedId.success) {
    return NextResponse.json({ error: 'Invalid lead id' }, { status: 400, headers: noStore() })
  }

  const body = await request.json().catch(() => null)
  const parsed = leadActivitySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid activity payload' },
      { status: 400, headers: noStore() },
    )
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Config error' }, { status: 500, headers: noStore() })
  }

  const { data: lead } = await supabase
    .from('leads')
    .select('id, assigned_to')
    .eq('id', parsedId.data)
    .eq('lead_vertical', 'property')
    .maybeSingle()

  if (!lead) {
    return NextResponse.json({ error: 'Lead not found' }, { status: 404, headers: noStore() })
  }
  if (lead.assigned_to !== agent.id) {
    return NextResponse.json(
      { error: 'Claim or be assigned this lead before logging activity.' },
      { status: 403, headers: noStore() },
    )
  }

  try {
    const result = await mutateLead({
      supabase,
      leadId: parsedId.data,
      activity: parsed.data,
      actor: { id: agent.id, name: agent.name },
    })
    return NextResponse.json(result, { headers: noStore() })
  } catch (err) {
    if (err instanceof LeadConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409, headers: noStore() })
    }
    logger.error('[agent/property/leads/:id/activities] error:', { detail: err })
    return NextResponse.json({ error: 'Failed to log activity' }, { status: 500, headers: noStore() })
  }
}
