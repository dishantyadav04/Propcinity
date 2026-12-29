import { NextRequest, NextResponse } from 'next/server'
import { requireAgentSession } from '@/lib/agent-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { ACTIVE_STATUSES } from '@/lib/lead-crm'
import { OPEN_LOAN_APPLICATION_STATUSES } from '@/lib/loan-application-schema'

/**
 * GET /api/agent/me
 * Returns the authenticated agent's identity, role permissions, visibility
 * scope, and live desk summary counts for the Agent Hub and navigation badges.
 */
export async function GET(request: NextRequest) {
  const agent = await requireAgentSession(request)
  if (!agent) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Config error' }, { status: 500, headers: noStore() })
  }

  const now = new Date().toISOString()
  const isPool = agent.visibilityScope === 'team_pool'

  const propertySummary = agent.canAccessProperty
    ? await Promise.all([
        supabase
          .from('leads')
          .select('id', { count: 'exact', head: true })
          .eq('lead_vertical', 'property')
          .eq('assigned_to', agent.id)
          .in('status', [...ACTIVE_STATUSES]),
        supabase
          .from('leads')
          .select('id', { count: 'exact', head: true })
          .eq('lead_vertical', 'property')
          .eq('assigned_to', agent.id)
          .in('status', [...ACTIVE_STATUSES])
          .not('next_follow_up_at', 'is', null)
          .lt('next_follow_up_at', now),
        supabase
          .from('leads')
          .select('id', { count: 'exact', head: true })
          .eq('lead_vertical', 'property')
          .eq('assigned_to', agent.id)
          .in('status', [...ACTIVE_STATUSES])
          .is('first_contacted_at', null),
        supabase
          .from('leads')
          .select('id', { count: 'exact', head: true })
          .eq('lead_vertical', 'property')
          .eq('assigned_to', agent.id)
          .eq('status', 'site_visit_scheduled')
          .gte('site_visit_at', now),
        isPool
          ? supabase
              .from('leads')
              .select('id', { count: 'exact', head: true })
              .eq('lead_vertical', 'property')
              .is('assigned_to', null)
              .in('status', [...ACTIVE_STATUSES])
          : Promise.resolve({ count: 0 }),
      ])
    : null

  const loanSummary = agent.canAccessLoan
    ? await Promise.all([
        supabase
          .from('loan_applications')
          .select('id', { count: 'exact', head: true })
          .eq('assigned_to', agent.id)
          .in('status', [...OPEN_LOAN_APPLICATION_STATUSES]),
        supabase
          .from('loan_applications')
          .select('id', { count: 'exact', head: true })
          .eq('assigned_to', agent.id)
          .eq('status', 'documents_pending'),
        supabase
          .from('loan_applications')
          .select('id', { count: 'exact', head: true })
          .eq('assigned_to', agent.id)
          .eq('status', 'sanctioned'),
        supabase
          .from('leads')
          .select('id', { count: 'exact', head: true })
          .eq('lead_vertical', 'loan')
          .eq('assigned_to', agent.id)
          .in('status', [...ACTIVE_STATUSES]),
        isPool
          ? supabase
              .from('loan_applications')
              .select('id', { count: 'exact', head: true })
              .is('assigned_to', null)
              .in('status', [...OPEN_LOAN_APPLICATION_STATUSES])
          : Promise.resolve({ count: 0 }),
        isPool
          ? supabase
              .from('leads')
              .select('id', { count: 'exact', head: true })
              .eq('lead_vertical', 'loan')
              .is('assigned_to', null)
              .in('status', [...ACTIVE_STATUSES])
          : Promise.resolve({ count: 0 }),
      ])
    : null

  return NextResponse.json(
    {
      agent: {
        id: agent.id,
        name: agent.name,
        email: agent.email,
        phone: agent.phone,
        canAccessLoan: agent.canAccessLoan,
        canAccessProperty: agent.canAccessProperty,
        visibilityScope: agent.visibilityScope,
      },
      summary: {
        property: propertySummary
          ? {
              active: propertySummary[0].count ?? 0,
              overdue: propertySummary[1].count ?? 0,
              uncontacted: propertySummary[2].count ?? 0,
              upcomingVisits: propertySummary[3].count ?? 0,
              unassignedPool: propertySummary[4].count ?? 0,
            }
          : null,
        loan: loanSummary
          ? {
              openApplications: loanSummary[0].count ?? 0,
              documentsPending: loanSummary[1].count ?? 0,
              sanctioned: loanSummary[2].count ?? 0,
              activeCallbacks: loanSummary[3].count ?? 0,
              unassignedApplications: loanSummary[4].count ?? 0,
              unassignedCallbacks: loanSummary[5].count ?? 0,
            }
          : null,
      },
    },
    { headers: noStore() },
  )
}
