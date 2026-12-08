import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerSupabaseClient, createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'
import { rankAdvisors, type AdvisorCandidate } from '@/lib/advisor-assignment'
import { sendCaseMessageNotification } from '@/lib/resend'
import { OPEN_CASE_STAGES, type AdvisorProfile } from '@/types/advisor'

const createCaseSchema = z.object({
  city: z.string().trim().min(2).max(60).default('Pune'),
  payment_mode: z.enum(['loan', 'cash']).default('loan'),
  property_type: z.enum(['flat', 'house', 'land']).default('flat'),
  budget_min: z.number().nonnegative().nullable().optional(),
  budget_max: z.number().nonnegative().nullable().optional(),
  language: z.string().trim().max(40).default('English'),
  buyer_name: z.string().trim().max(120).optional(),
  shortlist_project_ids: z.array(z.string().trim().max(120)).max(10).optional(),
})

export async function GET() {
  const supabase = await createServerSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: caseRow } = await supabase
    .from('cases')
    .select('*')
    .eq('buyer_id', user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!caseRow) {
    return NextResponse.json({ case: null, advisor: null, events: [], verifications: [], messages: [] }, { headers: noStore() })
  }

  const [{ data: advisor }, { data: events }, { data: verifications }, { data: messages }] = await Promise.all([
    caseRow.advisor_id
      ? supabase.from('advisors_public').select('*').eq('id', caseRow.advisor_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from('case_events')
      .select('*')
      .eq('case_id', caseRow.id)
      .eq('visible_to_buyer', true)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('verification_summaries')
      .select('*')
      .eq('case_id', caseRow.id)
      .order('updated_at', { ascending: false }),
    supabase
      .from('case_messages')
      .select('*')
      .eq('case_id', caseRow.id)
      .order('created_at', { ascending: true })
      .limit(100),
  ])

  return NextResponse.json(
    {
      case: caseRow,
      advisor: advisor ?? null,
      events: events ?? [],
      verifications: verifications ?? [],
      messages: messages ?? [],
    },
    { headers: noStore() },
  )
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const parsed = createCaseSchema.safeParse(await req.json().catch(() => ({})))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid case input', issues: parsed.error.issues }, { status: 400 })
  }

  // Return existing open case if buyer already has one
  const { data: existing } = await supabase
    .from('cases')
    .select('*')
    .eq('buyer_id', user.id)
    .in('stage', OPEN_CASE_STAGES)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (existing) {
    return NextResponse.json({ case: existing, alreadyExists: true }, { headers: noStore() })
  }

  const admin = createAdminSupabaseClient()
  if (!admin) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const [{ data: advisorsData }, { data: openCasesData }] = await Promise.all([
    admin.from('advisors').select('*').eq('is_active', true),
    admin.from('cases').select('advisor_id').in('stage', OPEN_CASE_STAGES).not('advisor_id', 'is', null),
  ])

  const loadCounts = new Map<string, number>()
  for (const row of openCasesData ?? []) {
    if (row.advisor_id) {
      loadCounts.set(row.advisor_id, (loadCounts.get(row.advisor_id) ?? 0) + 1)
    }
  }

  const advisors = (advisorsData ?? []) as AdvisorProfile[]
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

  const ranked = rankAdvisors(
    {
      city: parsed.data.city,
      language: parsed.data.language,
      budget_max: parsed.data.budget_max ?? null,
      property_type: parsed.data.property_type,
      payment_mode: parsed.data.payment_mode,
    },
    candidates,
  )

  const bestMatch = ranked[0] ?? null
  const assignedAdvisor = bestMatch ? advisors.find((a) => a.id === bestMatch.advisorId) ?? null : null

  const { data: created, error } = await admin
    .from('cases')
    .insert({
      buyer_id: user.id,
      advisor_id: assignedAdvisor?.id ?? null,
      stage: assignedAdvisor ? 'assigned' : 'explore',
      payment_mode: parsed.data.payment_mode,
      property_type: parsed.data.property_type,
      city: parsed.data.city,
      language: parsed.data.language,
      budget_min: parsed.data.budget_min ?? null,
      budget_max: parsed.data.budget_max ?? null,
      summary: {
        buyer_name: parsed.data.buyer_name || user.user_metadata?.full_name || 'Buyer',
        shortlist_project_ids: parsed.data.shortlist_project_ids ?? [],
        assignment_reasons: bestMatch?.reasons ?? [],
      },
    })
    .select('*')
    .single()

  if (error || !created) {
    console.error('[api/cases] create failed:', error?.code)
    return NextResponse.json({ error: 'Could not create case' }, { status: 500 })
  }

  await admin.from('case_events').insert({
    case_id: created.id,
    actor_type: 'system',
    kind: assignedAdvisor ? 'advisor_assigned' : 'case_opened',
    payload: {
      advisor_name: assignedAdvisor?.name ?? null,
      reasons: bestMatch?.reasons ?? [],
    },
    visible_to_buyer: true,
  })

  if (assignedAdvisor?.email) {
    const baseUrl = process.env.NEXT_PUBLIC_ADVISOR_URL || `${process.env.NEXT_PUBLIC_APP_URL || ''}/advisor`
    void sendCaseMessageNotification({
      recipientEmail: assignedAdvisor.email,
      recipientName: assignedAdvisor.name,
      caseId: created.id,
      senderLabel: 'Propcinity Case Desk',
      preview: `New ${parsed.data.property_type} (${parsed.data.payment_mode}) consulting case in ${parsed.data.city} assigned to you.`,
      caseUrl: `${baseUrl.replace(/\/$/, '')}/cases/${created.id}`,
    })
  }

  return NextResponse.json(
    {
      case: created,
      assignmentReasons: bestMatch?.reasons ?? [],
    },
    { status: 201, headers: noStore() },
  )
}
