import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import Card from '@/components/ui/Card'
import DataSourceNote from '@/components/ui/DataSourceNote'
import { canonicalUrl } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Trust Charter — Independent Advice & Data Standards | Propcinity',
  description:
    'How Propcinity stays free for buyers while keeping scoring, locality intelligence, and legal verification completely unbiased.',
  alternates: { canonical: canonicalUrl('/trust') },
}

const COMMITMENTS = [
  {
    title: 'Zero commercial input in scores or rankings',
    body: 'Shortlist scores, locality scores, and advisor assignment algorithms never take commercial payouts or developer incentives as inputs. Our unit tests enforce this rule.',
  },
  {
    title: 'Every locality indicator cites source and date',
    body: 'We display the exact source and last-updated date for every locality metric and automatically mark indicators stale when they pass freshness thresholds.',
  },
  {
    title: 'Red risk flags cap locality scores at 60',
    body: 'If a locality carries an unresolved red risk flag (such as a DP reservation conflict, flood line overlap, or active land dispute), its score is capped at 60 out of 100 regardless of amenities.',
  },
  {
    title: 'No demographic, caste, religion, or community scoring',
    body: 'Locality intelligence measures civic infrastructure, connectivity, water, approvals, and planning risks only — never community or demographic makeup.',
  },
  {
    title: 'Ranges with assumptions, never guaranteed returns',
    body: 'Future value outlooks are presented as Low, Base, and High ranges alongside stated assumptions. Real estate carries risk and we never promise returns.',
  },
  {
    title: 'Licensed human advocates sign off legal verification',
    body: 'AI never provides legal or tax advice. Before booking, a human licensed advocate reviews documents and signs off the Green, Amber, or Red verification summary.',
  },
]

export default function TrustPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="inline-flex items-center gap-2 rounded-full bg-[var(--success-light)] px-3 py-1 text-xs font-bold text-[#166534]">
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Trust &amp; Independence Charter</span>
      </div>
      <h1
        className="mt-4 text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-5xl"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        Free for buyers. Same advice whichever project you pick.
      </h1>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
        Buyers deserve to know exactly how recommendations are computed, where data comes from, and who signs off legal checks.
      </p>

      <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
        {COMMITMENTS.map((item) => (
          <Card key={item.title} padding="lg">
            <h2 className="text-lg font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
              {item.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {item.body}
            </p>
          </Card>
        ))}
      </div>

      <Card variant="raised" padding="md" className="mt-10">
        <DataSourceNote source="Propcinity Consulting Standards" updatedAt="2026-12-08" />
      </Card>

      <div className="mt-10">
        <Link
          href="/start"
          className="inline-flex min-h-12 items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary)] px-7 text-base font-bold text-white hover:opacity-90"
        >
          <span>Build my decision profile</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  )
}
