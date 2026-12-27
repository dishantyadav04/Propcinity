import LoanApplicationsManager from '@/components/admin/LoanApplicationsManager'

export default function AdminApplicationsPage() {
  return (
    <div className="max-w-6xl space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <h1
          className="text-2xl font-bold tracking-tight text-[var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Loan Applications
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Review borrower applications, update stage status, add operational notes, and audit every status change.
        </p>
      </div>
      <LoanApplicationsManager />
    </div>
  )
}
