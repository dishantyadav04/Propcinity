import BankProductManager from '@/components/admin/BankProductManager'

export default function AdminBanksPage() {
  return (
    <div className="max-w-6xl space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <h1
          className="text-2xl font-bold tracking-tight text-[var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Banks &amp; Loan Products
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Manage home-loan interest rates, fees, and eligibility rules shown across project Finance tabs and the Loans hub.
        </p>
      </div>
      <BankProductManager />
    </div>
  )
}
