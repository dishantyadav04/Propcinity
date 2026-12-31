import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAgentSession } from '@/lib/agent-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import {
  LeadConflictError,
  LeadTransitionError,
  leadPatchSchema,
  mutateLead,
} from '@/lib/lead-crm'
import { uuidParamSchema } from '@/lib/bank-schema'
import { auditLeadName, logAdminAction } from '@/lib/admin-audit-server'
import { shallowDiff } from '@/lib/audit'
import { logger } from '@/lib/logger'

const LEAD_SELECT = '*, projects(name, location, city, slug), advisors(id, name)'

const agentLeadPatchSchema = leadPatchSchema.and(
  z.object({ claim: z.boolean().optional() }),
)

type RouteContext = { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, context: RouteContext) {
  const agent = await requireAgentSession(request, 'property')
  if (!agent) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })
  }

  const { id } = await context.params
  const parsedId = uuidParamSchema.safeParse(id)
  if (!parsedId.success) {
    return NextResponse.json({ error: 'Invalid lead id' }, { status: 400, headers: noStore() })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Config error' }, { status: 500, headers: noStore() })
  }

  const { data: lead, error } = await supabase
    .from('leads')
    .select(LEAD_SELECT)
    .eq('id', parsedId.data)
    .eq('lead_vertical', 'property')
    .maybeSingle()

  if (error || !lead) {
    return NextResponse.json({ error: 'Lead not found' }, { status: 404, headers: noStore() })
  }

  const assignee = lead.assigned_to as string | null
  const canView =
    assignee === agent.id || (assignee === null && agent.visibilityScope === 'team_pool')
  if (!canView) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: noStore() })
  }

  const { data: activities } = await supabase
    .from('lead_activities')
    .select('*')
    .eq('lead_id', parsedId.data)
    .order('created_at', { ascending: false })
    .limit(100)

  return NextResponse.json(
    { lead, activities: activities ?? [] },
    { headers: noStore() },
  )
}

export async function PATCH(request: NextRequest, context: RouteContext) {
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
  const parsed = agentLeadPatchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid lead update' },
      { status: 400, headers: noStore() },
    )
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Config error' }, { status: 500, headers: noStore() })
  }

  const { data: before } = await supabase
    .from('leads')
    .select('*')
    .eq('id', parsedId.data)
    .eq('lead_vertical', 'property')
    .maybeSingle()

  if (!before) {
    return NextResponse.json({ error: 'Lead not found' }, { status: 404, headers: noStore() })
  }

  const assignee = before.assigned_to as string | null
  const { claim, assigned_to: _ignoredAssignedTo, ...leadPatch } = parsed.data
  void _ignoredAssignedTo

  if (claim) {
    if (agent.visibilityScope !== 'team_pool') {
      return NextResponse.json({ error: 'Pool claiming is not enabled' }, { status: 403, headers: noStore() })
    }
    if (assignee && assignee !== agent.id) {
      return NextResponse.json(
        { error: 'This lead was already claimed by another agent.' },
        { status: 409, headers: noStore() },
      )
    }
  } else if (assignee !== agent.id) {
    return NextResponse.json(
      { error: 'You can only update leads assigned to you.' },
      { status: 403, headers: noStore() },
    )
  }

  const actor = { id: agent.id, name: agent.name }
  try {
    const patch = {
      ...leadPatch,
      ...(claim ? { assigned_to: agent.id } : {}),
    }
    const result = await mutateLead({
      supabase,
      leadId: parsedId.data,
      patch,
      actor,
    })

    const changed = Object.keys(patch)
    await logAdminAction(
      request,
      {
        action: claim ? 'lead.claimed' : 'lead.updated',
        entityType: 'lead',
        entityId: parsedId.data,
        summary: claim
          ? `${agent.name} claimed ${auditLeadName(result.lead)}`
          : `${agent.name} updated ${auditLeadName(result.lead)} (${changed.join(', ')})`,
        meta: { changed, patch },
        diff: shallowDiff(
          Object.fromEntries(changed.map((k) => [k, (before as Record<string, unknown>)[k]])),
          patch as Record<string, unknown>,
        ),
      },
      actor,
    )

    return NextResponse.json(result, { headers: noStore() })
  } catch (err) {
    if (err instanceof LeadConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409, headers: noStore() })
    }
    if (err instanceof LeadTransitionError) {
      return NextResponse.json({ error: err.message }, { status: 400, headers: noStore() })
    }
    logger.error('[agent/property/leads/:id] update error:', { detail: err })
    return NextResponse.json({ error: 'Database operation failed' }, { status: 500, headers: noStore() })
  }
}
