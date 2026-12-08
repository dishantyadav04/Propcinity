import Link from 'next/link'
import { MessageSquare, ArrowRight } from 'lucide-react'
import { requireAdvisor } from '@/lib/advisor-auth'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import EmptyState from '@/components/ui/EmptyState'
import type { CaseRecord } from '@/types/advisor'

export default async function AdvisorMessagesPage() {
  await requireAdvisor()
  const supabase = await createServerSupabaseClient()
  const { data } = await supabase!
    .from('cases')
    .select('*')
    .order('updated_at', { ascending: false })

  const cases = (data ?? []) as CaseRecord[]

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
          Messages
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Buyer conversations tied directly to your assigned cases.
        </p>
      </div>

      {cases.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="h-6 w-6" />}
          title="No active case threads"
          description="When a case is assigned to you, its live buyer conversation will appear here."
        />
      ) : (
        <div className="space-y-3">
          {cases.map((c) => (
            <Card key={c.id} padding="md" className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-extrabold text-[var(--text-primary)]">
                    {c.accepted_at
                      ? ((c.summary?.buyer_name as string) || `Case ${c.id.slice(0, 8)}`)
                      : `Pending case (${c.city || 'Pune'})`}
                  </p>
                  <Badge tone="primary">{c.stage}</Badge>
                </div>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Last activity: {new Date(c.updated_at).toLocaleString('en-IN')}
                </p>
              </div>
              <Link
                href={`/advisor/cases/${c.id}`}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--primary)] px-4 text-xs font-bold text-white hover:opacity-95"
              >
                Open case thread
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
