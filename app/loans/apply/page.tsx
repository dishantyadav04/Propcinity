import type { Metadata } from 'next'
import { canonicalUrl } from '@/lib/seo'
import LoanApplyClient from '@/components/loans/LoanApplyClient'

export const metadata: Metadata = {
  title: 'Check Home Loan Offers & Apply | Propcinity Loans',
  description:
    'Check eligible home loan offers sorted by lowest APR, compare up to 3 lenders side by side, verify your mobile via OTP, and submit your application.',
  alternates: {
    canonical: canonicalUrl('/loans/apply'),
  },
}

export default async function LoanApplyPage({
  searchParams,
}: {
  searchParams: Promise<{ amount?: string; income?: string }>
}) {
  const params = await searchParams
  const initialAmount = params.amount ? Number(params.amount.replace(/\D/g, '')) || undefined : undefined
  const initialIncome = params.income ? Number(params.income.replace(/\D/g, '')) || undefined : undefined

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      <header className="space-y-2 border-b border-[var(--border)] pb-5">
        <p className="text-xs font-semibold text-[var(--primary-strong)]">Home loan aggregator</p>
        <h1
          className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Check eligible offers &amp; apply
        </h1>
        <p className="max-w-2xl text-sm text-[var(--text-secondary)]">
          All offers are computed from verified lender rate sheets and sorted by lowest APR by default. No fee is charged to borrowers, and no Aadhaar or PAN number is collected here.
        </p>
      </header>

      <LoanApplyClient initialLoanAmount={initialAmount} initialMonthlyIncome={initialIncome} />
    </div>
  )
}
