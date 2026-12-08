import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'

const workflowActionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('document'),
    category: z.enum(['rera', 'title', 'agreement', 'cost_sheet', 'sanction', 'verification', 'other']),
    title: z.string().trim().min(2).max(160),
    notes: z.string().trim().max(500).optional(),
  }),
  z.object({
    kind: z.literal('negotiation'),
    project_id: z.string().trim().min(1).max(120),
    project_name: z.string().trim().min(2).max(160),
    quoted_price: z.number().positive(),
    target_price: z.number().positive().optional(),
    benchmark_median: z.number().positive().optional(),
    status: z.enum(['reviewing', 'countered', 'agreed', 'walked_away']).default('reviewing'),
    notes: z.string().trim().max(600).optional(),
  }),
  z.object({
    kind: z.literal('milestone'),
    title: z.string().trim().min(2).max(160),
    stage_label: z.string().trim().min(2).max(60).default('construction'),
    due_date: z.string().trim().max(20).optional(),
    notes: z.string().trim().max(400).optional(),
  }),
  z.object({
    kind: z.literal('snagging_toggle'),
    id: z.string().uuid(),
    status: z.enum(['pending', 'ok', 'issue_logged', 'resolved']),
  }),
])

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const supabase = await createServerSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid case id' }, { status: 400 })
  }

  const [{ data: documents }, { data: negotiations }, { data: milestones }, { data: snagging }] =
    await Promise.all([
      supabase.from('case_documents').select('*').eq('case_id', id).order('created_at', { ascending: false }),
      supabase.from('case_negotiations').select('*').eq('case_id', id).order('updated_at', { ascending: false }),
      supabase.from('case_tracking_milestones').select('*').eq('case_id', id).order('created_at', { ascending: true }),
      supabase.from('case_snagging_items').select('*').eq('case_id', id).order('area', { ascending: true }),
    ])

  return NextResponse.json(
    {
      documents: documents ?? [],
      negotiations: negotiations ?? [],
      milestones: milestones ?? [],
      snagging: snagging ?? [],
    },
    { headers: noStore() },
  )
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const supabase = await createServerSupabaseClient()
  if (!supabase) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid case id' }, { status: 400 })
  }

  const parsed = workflowActionSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid workflow payload' }, { status: 400 })
  }

  const payload = parsed.data
  if (payload.kind === 'document') {
    const { data, error } = await supabase
      .from('case_documents')
      .insert({
        case_id: id,
        uploaded_by: user.id,
        category: payload.category,
        title: payload.title,
        notes: payload.notes ?? null,
      })
      .select('*')
      .single()
    if (error) return NextResponse.json({ error: 'Could not add document' }, { status: 400 })
    return NextResponse.json({ document: data }, { status: 201, headers: noStore() })
  }

  if (payload.kind === 'negotiation') {
    const { data, error } = await supabase
      .from('case_negotiations')
      .insert({
        case_id: id,
        project_id: payload.project_id,
        project_name: payload.project_name,
        quoted_price: payload.quoted_price,
        target_price: payload.target_price ?? null,
        benchmark_median: payload.benchmark_median ?? null,
        status: payload.status,
        notes: payload.notes ?? null,
      })
      .select('*')
      .single()
    if (error) return NextResponse.json({ error: 'Could not record negotiation' }, { status: 400 })
    return NextResponse.json({ negotiation: data }, { status: 201, headers: noStore() })
  }

  if (payload.kind === 'milestone') {
    const { data, error } = await supabase
      .from('case_tracking_milestones')
      .insert({
        case_id: id,
        title: payload.title,
        stage_label: payload.stage_label,
        due_date: payload.due_date || null,
        notes: payload.notes ?? null,
      })
      .select('*')
      .single()
    if (error) return NextResponse.json({ error: 'Could not add milestone' }, { status: 400 })
    return NextResponse.json({ milestone: data }, { status: 201, headers: noStore() })
  }

  const { data, error } = await supabase
    .from('case_snagging_items')
    .update({ status: payload.status, updated_at: new Date().toISOString() })
    .eq('id', payload.id)
    .eq('case_id', id)
    .select('*')
    .maybeSingle()
  if (error || !data) return NextResponse.json({ error: 'Could not update snagging item' }, { status: 400 })
  return NextResponse.json({ snaggingItem: data }, { headers: noStore() })
}
