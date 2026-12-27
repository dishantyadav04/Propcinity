'use client'

import Link from 'next/link'

interface LandingClosingCtaProps {
  onTalkToAdvisor: () => void
}

export default function LandingClosingCta({ onTalkToAdvisor }: LandingClosingCtaProps) {
  return (
    <section
      aria-labelledby="landing-closing-heading"
      className="bg-[var(--background)]"
    >
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-8 px-4 py-16 sm:px-6 md:flex-row md:items-center md:py-24">
        <div className="max-w-xl space-y-2.5">
          <h2
            id="landing-closing-heading"
            className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Ready to start with one advisor?
          </h2>
          <p className="text-base leading-relaxed text-[var(--text-secondary)]">
            Speak with a Pune home buying advisor at ₹0 cost, or browse verified projects on your own first.
          </p>
        </div>

        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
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
      </div>
    </section>
  )
}
