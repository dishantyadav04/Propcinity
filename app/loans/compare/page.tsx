import type { Metadata } from 'next'
import { canonicalUrl } from '@/lib/seo'
import BankCompareClient from '@/components/loans/BankCompareClient'
import LoanAdvisorCta from '@/components/loans/LoanAdvisorCta'

export const metadata: Metadata = {
  title: 'Compare Home Loan Bank Rates | Propcinity Loans',
  description:
    'Compare indicative home loan interest rates, monthly EMI, processing fees, and holding-period cost across banks.',
  alternates: {
    canonical: canonicalUrl('/loans/compare'),
  },
}

export default function CompareBanksPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <header className="space-y-2 border-b border-[var(--border)] pb-6">
        <p className="text-xs font-semibold text-[var(--primary-strong)]">
          Bank comparison
        </p>
        <h1
          className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Compare home loan offers by total cost
        </h1>
        <p className="max-w-2xl text-sm text-[var(--text-secondary)]">
          Compare banks side by side on interest rate, monthly EMI, processing fees (including GST), and total interest plus fees over your expected holding period.
        </p>
      </header>

      <BankCompareClient />

      <LoanAdvisorCta
        triggerSource="loans_compare"
        heading="Need help shortlisting banks approved for your project?"
      />
    </div>
  )
}
