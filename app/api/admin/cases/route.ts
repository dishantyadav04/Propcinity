import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { rankAdvisors, type AdvisorCandidate } from '@/lib/advisor-assignment'
import { OPEN_CASE_STAGES, type AdvisorProfile, type CaseRecord } from '@/types/advisor'

export async function GET(req: NextRequest) {
  if (!(await isAdminAuthenticated(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const [{ data: casesData }, { data: advisorsData }] = await Promise.all([
    supabase
      .from('cases')
      .select('*')
      .in('stage', OPEN_CASE_STAGES)
      .order('created_at', { ascending: false })
      .limit(200),
    supabase.from('advisors').select('*').order('name', { ascending: true }),
  ])

  const cases = (casesData ?? []) as CaseRecord[]
  const advisors = (advisorsData ?? []) as AdvisorProfile[]

  const loadCounts = new Map<string, number>()
  for (const c of cases) {
    if (c.advisor_id) {
      loadCounts.set(c.advisor_id, (loadCounts.get(c.advisor_id) ?? 0) + 1)
    }
  }

  const candidates: AdvisorCandidate[] = advisors.map((a) => ({
    id: a.id,
    cities: a.cities ?? [],
    languages: a.languages ?? [],
    specialisations: a.specialisations ?? [],
    budget_min: a.budget_min,
    budget_max: a.budget_max,
    max_active_cases: a.max_active_cases ?? 30,
    is_active: a.is_active,
    onboarded_at: a.onboarded_at,
    open_cases: loadCounts.get(a.id) ?? 0,
  }))

  const unassigned = cases
    .filter((c) => !c.advisor_id)
    .map((c) => ({
      ...c,
      suggestions: rankAdvisors(
        {
          city: c.city,
          language: c.language,
          budget_max: c.budget_max,
          property_type: c.property_type,
          payment_mode: c.payment_mode,
        },
        candidates,
      ).slice(0, 3),
    }))

  const staleThreshold = Date.now() - 48 * 60 * 60 * 1000
  const slaBreaches = cases.filter(
    (c) =>
      (!c.accepted_at && new Date(c.created_at).getTime() < Date.now() - 4 * 60 * 60 * 1000) ||
      new Date(c.updated_at).getTime() < staleThreshold,
  )

  const workload = advisors
    .filter((a) => a.is_active)
    .map((a) => ({
      id: a.id,
      name: a.name,
      staff_role: a.staff_role ?? 'advisor',
      open_cases: loadCounts.get(a.id) ?? 0,
      max_active_cases: a.max_active_cases ?? 30,
      onboarded: Boolean(a.onboarded_at),
    }))

  return NextResponse.json(
    {
      unassigned,
      slaBreaches,
      activeCount: cases.length,
      workload,
      advisors,
    },
    { headers: noStore() },
  )
}
