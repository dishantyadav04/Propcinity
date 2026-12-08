import { requireAdvisor } from '@/lib/advisor-auth'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'

export default async function AdvisorProfilePage() {
  const session = await requireAdvisor()
  const supabase = await createServerSupabaseClient()
  const { data: advisor } = await supabase!
    .from('advisors')
    .select('*')
    .eq('id', session.advisorId)
    .maybeSingle()

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
          Advisor Profile
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Profile fields are managed by Propcinity Admin to keep buyer-facing credentials verified.
        </p>
      </div>

      <Card padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">{advisor?.name ?? session.name}</h2>
            <p className="text-xs text-[var(--text-muted)]">{advisor?.email ?? ''}</p>
          </div>
          <Badge tone="primary">{session.staffRole}</Badge>
        </div>

        <dl className="divide-y divide-[var(--border)] text-sm">
          <div className="flex justify-between py-2.5">
            <dt className="text-[var(--text-muted)]">Cities</dt>
            <dd className="font-semibold text-[var(--text-primary)]">{(advisor?.cities ?? ['Pune']).join(', ')}</dd>
          </div>
          <div className="flex justify-between py-2.5">
            <dt className="text-[var(--text-muted)]">Languages</dt>
            <dd className="font-semibold text-[var(--text-primary)]">{(advisor?.languages ?? ['English', 'Hindi']).join(', ')}</dd>
          </div>
          <div className="flex justify-between py-2.5">
            <dt className="text-[var(--text-muted)]">Specialisations</dt>
            <dd className="font-semibold text-[var(--text-primary)]">
              {(advisor?.specialisations ?? []).length > 0 ? advisor.specialisations.join(', ') : 'General home buying'}
            </dd>
          </div>
          <div className="flex justify-between py-2.5">
            <dt className="text-[var(--text-muted)]">Years of experience</dt>
            <dd className="font-semibold text-[var(--text-primary)]">{advisor?.years_experience ?? 0} yrs</dd>
          </div>
        </dl>

        {advisor?.bio && (
          <div className="border-t border-[var(--border)] pt-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Bio</p>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{advisor.bio}</p>
          </div>
        )}
      </Card>
    </div>
  )
}
