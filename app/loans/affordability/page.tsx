import type { Metadata } from 'next'
import { canonicalUrl } from '@/lib/seo'
import AffordabilityCalculatorClient from '@/components/loans/AffordabilityCalculatorClient'
import LoanAdvisorCta from '@/components/loans/LoanAdvisorCta'

export const metadata: Metadata = {
  title: 'Home Affordability Calculator | Propcinity Loans',
  description:
    'Find out what home price and loan amount fit your monthly income, existing EMIs, age, credit band, and upfront savings.',
  alternates: {
    canonical: canonicalUrl('/loans/affordability'),
  },
}

export default function AffordabilityPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <header className="space-y-2 border-b border-[var(--border)] pb-6">
        <p className="text-xs font-semibold text-[var(--primary-strong)]">
          Affordability calculator
        </p>
        <h1
          className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          What home price can you afford?
        </h1>
        <p className="max-w-2xl text-sm text-[var(--text-secondary)]">
          Calculates your maximum property budget after accounting for loan-to-value tiers, FOIR income caps, age-based tenure limits, and Maharashtra purchase costs.
        </p>
      </header>

      <AffordabilityCalculatorClient />

      <LoanAdvisorCta
        triggerSource="loans_affordability"
        heading="Want help matching your budget to RERA-verified homes?"
      />
    </div>
  )
}
