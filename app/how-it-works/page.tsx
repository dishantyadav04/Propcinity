import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import Card from '@/components/ui/Card'
import ProgressTimeline, { BUYER_JOURNEY_STAGES } from '@/components/ui/ProgressTimeline'
import { canonicalUrl } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'How It Works — Pune Home-Buying Consulting | Propcinity',
  description:
    'See how Propcinity guides Pune homebuyers from decision profile and curated shortlist to advocate verification and handover.',
  alternates: { canonical: canonicalUrl('/how-it-works') },
}

const STAGES = [
  { step: '01', title: 'Decision Profile', body: 'Capture goal (live in or invest), property type (flat, independent house, or land), payment mode (loan or cash), realistic budget, family needs, and work/family locations.' },
  { step: '02', title: 'Curated Shortlist (5 to 10 picks)', body: 'We filter Pune inventory down to 5 to 10 high-fit projects with clear fit reasons, watch-outs, price vs benchmark, and all-in cost.' },
  { step: '03', title: 'Decision Room Comparison', body: 'Compare up to 3 finalists side by side on commute, locality intelligence, risks, and MahaRERA status alongside your advisor.' },
  { step: '04', title: 'Advisor Chat & Site Visits', body: 'Work with one assigned human advisor in a shared case file — no broker spam. Schedule structured site visits with checklists.' },
  { step: '05', title: 'Licensed Advocate Verification Gate', body: 'Before you pay a booking amount, a licensed advocate reviews title, approvals, MahaRERA, draft agreement, and locality risk flags.' },
  { step: '06', title: 'Negotiation, Loan / Payment Plan & Registration', body: 'Negotiate against locality price benchmarks, align bank sanction or self-funded milestones, and complete clean agreement registration.' },
  { step: '07', title: 'Tracking, Handover & After-sale', body: 'Track construction milestones, run a property-type snagging checklist at handover, and store all documents in your case vault.' },
]

export default function HowItWorksPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--primary)]">
        Consulting Process
      </p>
      <h1
        className="mt-3 text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-5xl"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        One structured path from first search to handover.
      </h1>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
        Whether you buy with a home loan or cash — a flat, independent house, or land — every step lives in one transparent case file shared with your advisor.
      </p>

      <div className="mt-8">
        <ProgressTimeline
          stages={BUYER_JOURNEY_STAGES.map((stage, i) => ({
            id: stage.id,
            label: stage.label,
            status: i === 0 ? 'current' : 'upcoming',
          }))}
        />
      </div>

      <div className="mt-10 space-y-4">
        {STAGES.map((item) => (
          <Card key={item.step} padding="md" className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-6">
            <span
              className="text-2xl font-extrabold text-[var(--primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {item.step}
            </span>
            <div>
              <h2
                className="text-lg font-bold text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {item.title}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {item.body}
              </p>
            </div>
          </Card>
        ))}
      </div>

      <Card variant="tint" padding="lg" className="mt-12 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
            Ready to start your decision profile?
          </h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Free for buyers. No obligation and no cold calls.
          </p>
        </div>
        <Link
          href="/start"
          className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary)] px-6 text-sm font-bold text-white hover:opacity-90"
        >
          <span>Build my decision profile</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </Card>
    </div>
  )
}
