import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import AdvisorCard from '@/components/consulting/AdvisorCard'
import Card from '@/components/ui/Card'
import { MOCK_PUBLIC_ADVISORS, type PublicAdvisor } from '@/lib/mock-advisors'
import { createStaticSupabaseClient } from '@/lib/supabase-server'
import { canonicalUrl } from '@/lib/seo'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Meet Your Pune Property Advisors & Advocates | Propcinity',
  description:
    'Work with a dedicated Pune home-buying advisor and licensed legal reviewer — salaried, unbiased, and free for buyers.',
  alternates: { canonical: canonicalUrl('/advisors') },
}

async function loadPublicAdvisors(): Promise<PublicAdvisor[]> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (
    process.env.NEXT_PUBLIC_USE_MOCK_DATA === 'true' ||
    !supabaseUrl ||
    supabaseUrl.includes('placeholder.supabase.co')
  ) {
    return MOCK_PUBLIC_ADVISORS
  }
  try {
    const supabase = createStaticSupabaseClient()
    if (!supabase) return MOCK_PUBLIC_ADVISORS
    const { data, error } = await supabase
      .from('advisors_public')
      .select('id, name, photo_url, bio, languages, cities, specialisations, staff_role')
      .order('name', { ascending: true })
    if (error || !data || data.length === 0) {
      return MOCK_PUBLIC_ADVISORS
    }
    return data as PublicAdvisor[]
  } catch {
    return MOCK_PUBLIC_ADVISORS
  }
}

export default async function AdvisorsPage() {
  const advisors = await loadPublicAdvisors()

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="max-w-3xl">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--primary)]">
          Your Advisory Team
        </p>
        <h1
          className="mt-3 text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-5xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Human advisors backed by verified data.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[var(--text-secondary)]">
          Every buyer is matched with one advisor by city, language, property type, budget range, and current workload — never by commercial targets. Legal verification summaries are signed off separately by licensed advocates.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {advisors.map((advisor) => (
          <AdvisorCard key={advisor.id} advisor={advisor} />
        ))}
      </div>

      <Card variant="tint" padding="lg" className="mt-12 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
            Get matched with the right advisor automatically
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Complete your decision profile so we pair you with an advisor who knows your micro-market and speaks your preferred language.
          </p>
        </div>
        <Link
          href="/start"
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary)] px-6 text-sm font-bold text-white hover:opacity-90"
        >
          <span>Build my decision profile</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </Card>
    </div>
  )
}
