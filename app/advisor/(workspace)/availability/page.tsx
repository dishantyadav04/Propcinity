import { requireAdvisor } from '@/lib/advisor-auth'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import Card from '@/components/ui/Card'
import Stat from '@/components/ui/Stat'
import { OPEN_CASE_STAGES } from '@/types/advisor'

export default async function AdvisorAvailabilityPage() {
  const session = await requireAdvisor()
  const supabase = await createServerSupabaseClient()
  const [{ data: advisor }, { count: openCount }] = await Promise.all([
    supabase!.from('advisors').select('max_active_cases, is_active, cities, languages').eq('id', session.advisorId).maybeSingle(),
    supabase!.from('cases').select('id', { count: 'exact', head: true }).in('stage', OPEN_CASE_STAGES),
  ])

  const maxLoad = advisor?.max_active_cases ?? 30
  const currentLoad = openCount ?? 0
  const utilization = Math.min(100, Math.round((currentLoad / Math.max(1, maxLoad)) * 100))

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
          Availability & Capacity
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Capacity caps prevent overload so every assigned buyer receives timely guidance.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label="Active cases" value={currentLoad} />
        <Stat label="Case capacity cap" value={maxLoad} />
        <Stat label="Utilization" value={`${utilization}%`} />
      </div>

      <Card padding="lg" className="space-y-3">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
          Standard SLA expectations
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-[var(--text-secondary)]">
          <li>Accept or decline newly assigned cases within 4 business hours.</li>
          <li>Respond to buyer case messages within 24 hours.</li>
          <li>Contact Admin if you need to pause new assignments or adjust your capacity cap.</li>
        </ul>
      </Card>
    </div>
  )
}
