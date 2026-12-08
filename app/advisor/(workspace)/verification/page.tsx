import Link from 'next/link'
import { ShieldCheck } from 'lucide-react'
import { requireAdvisor } from '@/lib/advisor-auth'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import EmptyState from '@/components/ui/EmptyState'
import VerificationReviewWorkspace from '@/components/advisor/VerificationReviewWorkspace'
import type { CaseRecord, VerificationSummaryRecord } from '@/types/advisor'

export default async function AdvisorVerificationPage() {
  const session = await requireAdvisor()
  const supabase = await createServerSupabaseClient()
  const [{ data: summariesData }, { data: casesData }] = await Promise.all([
    supabase!.from('verification_summaries').select('*').order('updated_at', { ascending: false }).limit(50),
    supabase!.from('cases').select('id, property_type, city, summary').order('updated_at', { ascending: false }).limit(50),
  ])

  const summaries = (summariesData ?? []) as VerificationSummaryRecord[]
  const cases = ((casesData ?? []) as Array<Pick<CaseRecord, 'id' | 'property_type' | 'city' | 'summary'>>).map(
    (c) => ({
      id: c.id,
      label: `${(c.summary?.buyer_name as string) || `Case ${c.id.slice(0, 8)}`} (${c.city || 'Pune'})`,
      propertyType: (c.property_type ?? 'flat') as 'flat' | 'house' | 'land',
    }),
  )

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
          Verification Summaries
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Pre-booking legal and document verification status. Final sign-off is restricted to licensed legal reviewers.
        </p>
      </div>

      <VerificationReviewWorkspace staffRole={session.staffRole} cases={cases} />

      <div className="space-y-3">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
          Published & Draft Summaries ({summaries.length})
        </h2>
        {summaries.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="h-6 w-6" />}
            title="No verification summaries yet"
            description="Use the workbench above when a buyer is ready for pre-booking advocate verification."
          />
        ) : (
          summaries.map((v) => (
            <Card key={v.id} padding="md" className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={v.status === 'green' ? 'success' : v.status === 'red' ? 'danger' : 'warning'}>
                    {v.status.toUpperCase()}
                  </Badge>
                  <span className="text-sm font-bold text-[var(--text-primary)]">
                    Case {v.case_id.slice(0, 8)} · {v.project_id}
                  </span>
                  {v.signed_off_at ? (
                    <span className="text-xs font-semibold text-[#16A34A]">
                      Signed off {new Date(v.signed_off_at).toLocaleDateString('en-IN')}
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-[#D97706]">Pending advocate sign-off</span>
                  )}
                </div>
                {v.advocate_notes && (
                  <p className="mt-1 text-xs text-[var(--text-secondary)] line-clamp-2">{v.advocate_notes}</p>
                )}
              </div>
              <Link
                href={`/advisor/cases/${v.case_id}`}
                className="text-xs font-bold text-[var(--primary)] hover:underline"
              >
                Inspect case
              </Link>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
