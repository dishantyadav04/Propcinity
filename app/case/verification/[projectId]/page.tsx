import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import VerificationSummaryGate from '@/components/case/VerificationSummaryGate'
import type { VerificationSummaryRecord } from '@/types/advisor'

export const metadata: Metadata = {
  title: 'Pre-Booking Verification Gate | Propcinity',
  robots: { index: false, follow: false },
}

export default async function CaseVerificationPage({
  params,
}: {
  params: Promise<{ projectId: string }>
}) {
  const { projectId } = await params
  const supabase = await createServerSupabaseClient()
  if (!supabase) redirect('/case')

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect(`/auth/signin?next=/case/verification/${encodeURIComponent(projectId)}`)

  const { data: caseRow } = await supabase
    .from('cases')
    .select('id')
    .eq('buyer_id', user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!caseRow) redirect('/case')

  const [{ data: verification }, { data: project }] = await Promise.all([
    supabase
      .from('verification_summaries')
      .select('*')
      .eq('case_id', caseRow.id)
      .eq('project_id', projectId)
      .maybeSingle(),
    supabase
      .from('projects_public')
      .select('name')
      .or(`id.eq.${projectId},slug.eq.${projectId}`)
      .limit(1)
      .maybeSingle(),
  ])

  let advocateName: string | null = null
  if (verification?.signed_off_by) {
    const { data: adv } = await supabase
      .from('advisors_public')
      .select('name')
      .eq('id', verification.signed_off_by)
      .maybeSingle()
    advocateName = adv?.name ?? null
  }

  return (
    <VerificationSummaryGate
      caseId={caseRow.id}
      projectId={projectId}
      projectName={project?.name ?? `Project ${projectId}`}
      verification={(verification as VerificationSummaryRecord) ?? null}
      advocateName={advocateName}
    />
  )
}
