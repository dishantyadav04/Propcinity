import type { Metadata } from 'next'
import { canonicalUrl } from '@/lib/seo'
import EmiCalculatorClient from '@/components/loans/EmiCalculatorClient'
import LoanAdvisorCta from '@/components/loans/LoanAdvisorCta'

export const metadata: Metadata = {
  title: 'Home Loan EMI & Prepayment Calculator | Propcinity Loans',
  description:
    'Calculate monthly home loan EMI, total interest, yearly amortisation schedule, and prepayment savings.',
  alternates: {
    canonical: canonicalUrl('/loans/emi-calculator'),
  },
}

export default function EmiCalculatorPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <header className="space-y-2 border-b border-[var(--border)] pb-6">
        <p className="text-xs font-semibold text-[var(--primary-strong)]">
          EMI calculator
        </p>
        <h1
          className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Home loan EMI, amortisation &amp; prepayment
        </h1>
        <p className="max-w-2xl text-sm text-[var(--text-secondary)]">
          Estimate your monthly instalment, inspect year-by-year principal and interest repayment, and test how extra payments shorten your loan.
        </p>
      </header>

      <EmiCalculatorClient />

      <LoanAdvisorCta
        triggerSource="loans_emi"
        heading="Planning your monthly EMI alongside possession timelines?"
      />
    </div>
  )
}
