'use client'

import Link from 'next/link'
import JourneyBuilding from './JourneyBuilding'

interface LandingHeroProps {
  onTalkToAdvisor: () => void
}

export default function LandingHero({ onTalkToAdvisor }: LandingHeroProps) {
  return (
    <section
      aria-labelledby="landing-hero-heading"
      className="architectural-grid border-b border-[var(--border)]"
    >
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:py-24">
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:items-center lg:gap-12">
          <div className="space-y-7 lg:col-span-6">
            <h1
              id="landing-hero-heading"
              className="text-4xl font-bold leading-[1.06] tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-[3.5rem]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              From shortlist to keys, with one advisor beside you.
            </h1>

            <p className="max-w-[54ch] text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
              Propcinity helps Pune home buyers choose an apartment, arrange a home loan, book with the developer, and reach possession, at ₹0 cost to the buyer.
            </p>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={onTalkToAdvisor}
                className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-7 py-3 text-base font-semibold text-white transition-colors duration-150 hover:bg-[var(--primary-hover)]"
              >
                Talk to an advisor
              </button>
              <Link
                href="/explore"
                className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-7 py-3 text-base font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--text-primary)]"
              >
                Explore projects
              </Link>
            </div>

            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Pune residential projects. Buyers pay ₹0; developers pay our commission when a purchase completes.
            </p>
          </div>

          <div className="lg:col-span-6">
            <JourneyBuilding onTalkToAdvisor={onTalkToAdvisor} />
          </div>
        </div>
      </div>
    </section>
  )
}
