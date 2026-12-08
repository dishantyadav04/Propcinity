import Link from 'next/link'
import { requireAdvisor } from '@/lib/advisor-auth'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import { formatINR } from '@/lib/finance-calculations'
import type { CaseRecord } from '@/types/advisor'

export default async function AdvisorCasesPage() {
  await requireAdvisor()
  const supabase = await createServerSupabaseClient()
  const { data } = await supabase!
    .from('cases')
    .select('*')
    .order('updated_at', { ascending: false })

  const cases = (data ?? []) as CaseRecord[]

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
          Assigned Cases ({cases.length})
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Row-level security ensures you only see cases assigned directly to you.
        </p>
      </div>

      <Card padding="none" className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-[var(--surface-raised)]/60">
            <tr>
              {['Case / Buyer', 'Stage', 'Payment', 'Property', 'Budget', 'Status'].map((h) => (
                <th key={h} className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {cases.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-[var(--text-muted)]">
                  No cases assigned yet.
                </td>
              </tr>
            ) : (
              cases.map((c) => (
                <tr key={c.id} className="hover:bg-[var(--surface-raised)]/40">
                  <td className="px-4 py-3.5">
                    <Link href={`/advisor/cases/${c.id}`} className="font-bold text-[var(--text-primary)] hover:text-[var(--primary)]">
                      {c.accepted_at
                        ? ((c.summary?.buyer_name as string) || `Case ${c.id.slice(0, 8)}`)
                        : `Pending acceptance (${c.city || 'Pune'})`}
                    </Link>
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge tone="primary">{c.stage}</Badge>
                  </td>
                  <td className="px-4 py-3.5 text-xs font-semibold uppercase text-[var(--text-secondary)]">
                    {c.payment_mode || '—'}
                  </td>
                  <td className="px-4 py-3.5 text-xs font-semibold uppercase text-[var(--text-secondary)]">
                    {c.property_type || '—'}
                  </td>
                  <td className="px-4 py-3.5 font-bold tabular-nums">
                    {c.budget_max ? formatINR(c.budget_max) : 'TBD'}
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge tone={c.accepted_at ? 'success' : 'warning'}>
                      {c.accepted_at ? 'Accepted' : 'Needs acceptance'}
                    </Badge>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
    </div>
  )
}
