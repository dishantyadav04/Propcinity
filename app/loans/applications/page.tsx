import type { Metadata } from 'next'
import { canonicalUrl } from '@/lib/seo'
import LoanApplicationsClient from '@/components/loans/LoanApplicationsClient'

export const metadata: Metadata = {
  title: 'Track Home Loan Applications | Propcinity Loans',
  description:
    'Track the status of your home loan applications from submission to disbursement and prepare your document checklist.',
  alternates: {
    canonical: canonicalUrl('/loans/applications'),
  },
  robots: { index: false, follow: false },
}

export default function LoanApplicationsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      <header className="space-y-2 border-b border-[var(--border)] pb-5">
        <p className="text-xs font-semibold text-[var(--primary-strong)]">Application tracker</p>
        <h1
          className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Your home loan applications
        </h1>
        <p className="max-w-2xl text-sm text-[var(--text-secondary)]">
          Sign in with your verified mobile number to view your application timeline and prepare documents required by lenders.
        </p>
      </header>

      <LoanApplicationsClient />
    </div>
  )
}
