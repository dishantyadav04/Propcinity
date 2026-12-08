import Link from 'next/link'
import { ShieldCheck } from 'lucide-react'
import { requireAdvisor } from '@/lib/advisor-auth'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import EmptyState from '@/components/ui/EmptyState'
import type { VerificationSummaryRecord } from '@/types/advisor'

export default async function AdvisorVerificationPage() {
  const session = await requireAdvisor()
  const supabase = await createServerSupabaseClient()
  const { data } = await supabase!
    .from('verification_summaries')
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(50)

  const summaries = (data ?? []) as VerificationSummaryRecord[]
  const isLegalReviewer = session.staffRole === 'legal_reviewer'

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
            Verification Summaries
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Pre-booking legal and document verification status. Final sign-off is restricted to licensed legal reviewers.
          </p>
        </div>
        <Badge tone={isLegalReviewer ? 'success' : 'neutral'}>
          {isLegalReviewer ? 'Licensed legal reviewer — sign-off enabled' : `Role: ${session.staffRole} (read-only sign-off)`}
        </Badge>
      </div>

      {summaries.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-6 w-6" />}
          title="No verification summaries yet"
          description="Open an assigned case to initiate pre-booking verification with our licensed legal advocate."
        />
      ) : (
        <div className="space-y-3">
          {summaries.map((v) => (
            <Card key={v.id} padding="md" className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={v.status === 'green' ? 'success' : v.status === 'red' ? 'danger' : 'warning'}>
                    {v.status.toUpperCase()}
                  </Badge>
                  <span className="text-sm font-bold text-[var(--text-primary)]">
                    Case {v.case_id.slice(0, 8)}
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
          ))}
        </div>
      )}
    </div>
  )
}
