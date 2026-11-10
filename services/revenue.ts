import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { computeCommission, resolveCommissionRule, type CommissionRule } from '@/lib/commission'
import type { RevenueProjectRow, RevenueSummary } from '@/types/revenue'

type JoinedProject = {
  name?: string | null
  commission_rate?: number | null
  commission_tier_threshold?: number | null
  commission_tier_rate?: number | null
}

type ClosedLeadRow = {
  project_id: string | null
  closed_value: number | string | null
  projects: JoinedProject | JoinedProject[] | null
}

function parseCommissionSetting(value: unknown): CommissionRule {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { rate: 0, threshold: 0, tierRate: 0 }
  }
  const record = value as Record<string, unknown>
  const number = (key: string) => {
    const parsed = Number(record[key])
    return Number.isFinite(parsed) ? parsed : 0
  }
  return {
    rate: number('rate'),
    threshold: number('tier_threshold'),
    tierRate: number('tier_rate'),
  }
}

/**
 * Closed-won revenue for a date range, grouped by project.
 *
 * `status_changed_at` is used as the close date (the CRM sets it on every
 * status transition). Projects without a commission rule fall back to the
 * `commission_default` admin setting, then to 0%.
 */
export async function adminGetRevenue({
  from,
  to,
}: {
  from?: string
  to?: string
} = {}): Promise<RevenueSummary> {
  const supabase = createAdminSupabaseClient()
  if (!supabase) throw new Error('Admin Supabase client unavailable')

  const [{ data: setting }, leadsResult] = await Promise.all([
    supabase
      .from('admin_settings')
      .select('value')
      .eq('key', 'commission_default')
      .maybeSingle(),
    (() => {
      let query = supabase
        .from('leads')
        .select('project_id, closed_value, projects(name, commission_rate, commission_tier_threshold, commission_tier_rate)')
        .eq('status', 'closed_won')
        .not('closed_value', 'is', null)

      if (from) query = query.gte('status_changed_at', from)
      if (to) query = query.lte('status_changed_at', to)
      return query
    })(),
  ])

  if (leadsResult.error) throw leadsResult.error

  const fallback = parseCommissionSetting(setting?.value)
  const groups = new Map<string | null, RevenueProjectRow>()

  for (const row of (leadsResult.data ?? []) as unknown as ClosedLeadRow[]) {
    const joined = Array.isArray(row.projects) ? row.projects[0] : row.projects
    const key = row.project_id ?? null
    const existing = groups.get(key) ?? {
      projectId: key,
      projectName: joined?.name ?? 'No project',
      deals: 0,
      grossValue: 0,
      commission: 0,
    }

    const value = Math.max(0, Number(row.closed_value) || 0)
    const rule = resolveCommissionRule(
      {
        rate: joined?.commission_rate,
        threshold: joined?.commission_tier_threshold,
        tierRate: joined?.commission_tier_rate,
      },
      fallback,
    )

    existing.deals += 1
    existing.grossValue += value
    existing.commission += computeCommission(value, rule)
    groups.set(key, existing)
  }

  const projects = [...groups.values()]
    .map((row) => ({
      ...row,
      grossValue: Math.round(row.grossValue * 100) / 100,
      commission: Math.round(row.commission * 100) / 100,
    }))
    .sort((a, b) => b.commission - a.commission)

  return {
    totals: {
      deals: projects.reduce((sum, row) => sum + row.deals, 0),
      grossValue: Math.round(projects.reduce((sum, row) => sum + row.grossValue, 0) * 100) / 100,
      commission: Math.round(projects.reduce((sum, row) => sum + row.commission, 0) * 100) / 100,
    },
    projects,
  }
}
