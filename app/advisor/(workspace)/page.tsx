import Link from 'next/link'
import { requireAdvisor } from '@/lib/advisor-auth'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import Card from '@/components/ui/Card'
import Stat from '@/components/ui/Stat'
import Badge from '@/components/ui/Badge'
import { formatINR } from '@/lib/finance-calculations'
import type { CaseRecord } from '@/types/advisor'

export default async function AdvisorTodayPage() {
  const session = await requireAdvisor()
  const supabase = await createServerSupabaseClient()

  // RLS automatically restricts cases to this advisor only
  const { data: casesData } = await supabase!
    .from('cases')
    .select('*')
    .order('updated_at', { ascending: false })
    .limit(50)

  const cases = (casesData ?? []) as CaseRecord[]
  const newAssignments = cases.filter((c) => !c.accepted_at)
  const activeCases = cases.filter((c) => c.accepted_at && c.stage !== 'closed' && c.stage !== 'lost')
  const inVerification = activeCases.filter((c) => c.stage === 'verification')

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)] sm:text-3xl" style={{ fontFamily: 'var(--font-display)' }}>
          Good day, {session.name.split(' ')[0]}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Your daily queue of assigned buyer cases, pending acceptances, and verification follow-ups.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="New assignments" value={newAssignments.length} tone="primary" />
        <Stat label="Active cases" value={activeCases.length} />
        <Stat label="In verification" value={inVerification.length} tone="warning" />
        <Stat label="Staff role" value={session.staffRole.replace('_', ' ')} />
      </div>

      <Card padding="lg" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold" style={{ fontFamily: 'var(--font-display)' }}>
            New assignments ({newAssignments.length})
          </h2>
          <Link href="/advisor/cases" className="text-xs font-bold text-[var(--primary)] hover:underline">
            View all cases
          </Link>
        </div>

        {newAssignments.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">
            No pending case assignments right now.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {newAssignments.map((c) => (
              <li key={c.id} className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    {c.city || 'Pune'} · {c.property_type || 'flat'} · {c.payment_mode || 'loan'}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Budget: {c.budget_max ? formatINR(c.budget_max) : 'TBD'} · Language: {c.language || 'English'}
                  </p>
                </div>
                <Link
                  href={`/advisor/cases/${c.id}`}
                  className="inline-flex min-h-9 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary)] px-4 text-xs font-bold text-white"
                >
                  Review &amp; accept
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card padding="lg" className="space-y-4">
        <h2 className="text-lg font-bold" style={{ fontFamily: 'var(--font-display)' }}>
          Recently active cases
        </h2>
        {activeCases.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No active accepted cases yet.</p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {activeCases.slice(0, 8).map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <Link href={`/advisor/cases/${c.id}`} className="text-sm font-bold text-[var(--text-primary)] hover:text-[var(--primary)]">
                    {(c.summary?.buyer_name as string) || `Case ${c.id.slice(0, 8)}`}
                  </Link>
                  <p className="text-xs text-[var(--text-muted)]">
                    {c.city || 'Pune'} · {c.payment_mode || 'loan'} · {c.property_type || 'flat'}
                  </p>
                </div>
                <Badge tone="neutral">{c.stage}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
