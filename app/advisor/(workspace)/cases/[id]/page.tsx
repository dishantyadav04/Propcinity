import { notFound } from 'next/navigation'
import { requireAdvisor } from '@/lib/advisor-auth'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import CaseFileWorkspace from '@/components/advisor/CaseFileWorkspace'
import type { CaseRecord } from '@/types/advisor'

export default async function AdvisorCaseFilePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  await requireAdvisor()
  const supabase = await createServerSupabaseClient()

  // RLS returns the row only if this case is assigned to the signed-in advisor.
  const { data: kase } = await supabase!
    .from('cases')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (!kase) notFound()

  const { data: notes } = await supabase!
    .from('advisor_private_notes')
    .select('id, body, created_at')
    .eq('case_id', id)
    .order('created_at', { ascending: false })

  return (
    <CaseFileWorkspace
      initialCase={kase as CaseRecord}
      initialNotes={(notes ?? []) as Array<{ id: string; body: string; created_at: string }>}
    />
  )
}
