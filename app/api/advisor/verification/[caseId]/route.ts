import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getAdvisorSession } from '@/lib/advisor-auth'
import { createAdminSupabaseClient } from '@/lib/supabase-server'
import { noStore } from '@/lib/cache-control'

const findingSchema = z.object({
  category: z.enum(['title', 'approvals', 'rera', 'agreement', 'locality_risk']),
  label: z.string().trim().min(2).max(160),
  status: z.enum(['green', 'amber', 'red']),
  summary: z.string().trim().min(2).max(1000),
  aiNote: z.string().trim().max(500).optional(),
})

const localityFlagSchema = z.object({
  category: z.string().trim().min(2).max(80),
  severity: z.enum(['green', 'amber', 'red']),
  summary: z.string().trim().min(2).max(600),
  source: z.string().trim().min(2).max(160),
  updatedAt: z.string().trim().min(4).max(40),
})

const verificationPayloadSchema = z.object({
  project_id: z.string().trim().min(1).max(120),
  status: z.enum(['green', 'amber', 'red']),
  findings: z.array(findingSchema).min(1).max(20),
  locality_flags: z.array(localityFlagSchema).max(10).default([]),
  advocate_notes: z.string().trim().min(5, 'Advocate sign-off notes are required').max(3000),
  sign_off: z.boolean().default(true),
})

/**
 * Publish or sign off a pre-booking verification summary for a case.
 * STRICT SECURITY RULE: Only `legal_reviewer` (human licensed advocate) may publish/sign off.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ caseId: string }> },
) {
  const session = await getAdvisorSession()
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  if (session.staffRole !== 'legal_reviewer') {
    return NextResponse.json(
      { error: 'Forbidden: Only a licensed legal reviewer can sign off verification summaries.' },
      { status: 403 },
    )
  }

  const { caseId } = await params
  if (!z.string().uuid().safeParse(caseId).success) {
    return NextResponse.json({ error: 'Invalid case id' }, { status: 400 })
  }

  const parsed = verificationPayloadSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid verification payload', issues: parsed.error.issues }, { status: 400 })
  }

  const admin = createAdminSupabaseClient()
  if (!admin) return NextResponse.json({ error: 'Config error' }, { status: 500 })

  const { data: caseRow } = await admin.from('cases').select('id').eq('id', caseId).maybeSingle()
  if (!caseRow) {
    return NextResponse.json({ error: 'Case not found' }, { status: 404 })
  }

  const now = new Date().toISOString()
  const { data: existing } = await admin
    .from('verification_summaries')
    .select('id')
    .eq('case_id', caseId)
    .eq('project_id', parsed.data.project_id)
    .maybeSingle()

  const recordPayload = {
    case_id: caseId,
    project_id: parsed.data.project_id,
    status: parsed.data.status,
    findings: parsed.data.findings,
    locality_flags: parsed.data.locality_flags,
    advocate_notes: parsed.data.advocate_notes,
    signed_off_by: parsed.data.sign_off ? session.advisorId : null,
    signed_off_at: parsed.data.sign_off ? now : null,
    updated_at: now,
  }

  const query = existing
    ? admin.from('verification_summaries').update(recordPayload).eq('id', existing.id).select('*').single()
    : admin.from('verification_summaries').insert(recordPayload).select('*').single()

  const { data: saved, error } = await query
  if (error || !saved) {
    console.error('[advisor/verification] save failed:', error?.code)
    return NextResponse.json({ error: 'Could not save verification summary' }, { status: 500 })
  }

  await admin.from('case_events').insert({
    case_id: caseId,
    actor_type: 'advisor',
    actor_id: session.userId,
    kind: parsed.data.sign_off ? 'verification_signed_off' : 'verification_draft_updated',
    payload: {
      project_id: parsed.data.project_id,
      status: parsed.data.status,
      advocate_name: session.name,
    },
    visible_to_buyer: true,
  })

  return NextResponse.json({ verification: saved }, { headers: noStore() })
}
