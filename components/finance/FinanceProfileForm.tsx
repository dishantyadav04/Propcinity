'use client'

import type { CreditBand, EmploymentType } from '@/lib/finance-engine'
import type { StoredFinance } from '@/lib/finance-profile'
import { formatIndianNumber } from '@/lib/finance-calculations'

const CREDIT: { value: CreditBand; label: string }[] = [
  { value: 'excellent', label: '750 and above' },
  { value: 'good', label: '700 to 749' },
  { value: 'fair', label: '650 to 699' },
  { value: 'poor', label: 'Below 650' },
  { value: 'unknown', label: 'I do not know' },
]

function Money({ label, value, onChange, hint }: { label: string; value: number; onChange: (n: number) => void; hint?: string }) {
  return (
    <label className="space-y-1 text-xs">
      <span className="font-semibold text-[var(--text-primary)]">{label}</span>
      <input
        inputMode="numeric"
        value={formatIndianNumber(value)}
        placeholder="0"
        onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '')) || 0)}
        className="w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25"
      />
      {hint && <span className="block text-[11px] text-[var(--text-muted)]">{hint}</span>}
    </label>
  )
}

export default function FinanceProfileForm({
  finance, onChange, showRent = false,
}: { finance: StoredFinance; onChange: (patch: Partial<StoredFinance>) => void; showRent?: boolean }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Money label="Your monthly income (INR)" value={finance.monthlyIncome} onChange={(n) => onChange({ monthlyIncome: n })} />
        <Money label="Co-applicant income (INR)" value={finance.coApplicantIncome ?? 0} onChange={(n) => onChange({ coApplicantIncome: n })} hint="Optional" />
        <Money label="Existing EMIs per month (INR)" value={finance.existingEmis} onChange={(n) => onChange({ existingEmis: n })} />
        <Money label="Savings you can put in (INR)" value={finance.savings} onChange={(n) => onChange({ savings: n })} hint="Down payment and costs" />
        <label className="space-y-1 text-xs">
          <span className="font-semibold text-[var(--text-primary)]">Your age</span>
          <input
            inputMode="numeric"
            value={finance.age ? String(finance.age) : ''}
            placeholder="e.g. 32"
            onChange={(e) => onChange({ age: Number(e.target.value.replace(/\D/g, '')) || 0 })}
            className="w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-semibold text-[var(--text-primary)]">Employment</span>
          <select
            value={finance.employment}
            onChange={(e) => onChange({ employment: e.target.value as EmploymentType })}
            className="w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25"
          >
            <option value="salaried">Salaried</option>
            <option value="self_employed">Self-employed</option>
          </select>
        </label>
        <label className="space-y-1 text-xs sm:col-span-2">
          <span className="font-semibold text-[var(--text-primary)]">Credit score (CIBIL)</span>
          <select
            value={finance.creditBand}
            onChange={(e) => onChange({ creditBand: e.target.value as CreditBand })}
            className="w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25"
          >
            {CREDIT.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
        {showRent && (
          <div className="sm:col-span-2">
            <Money label="Rent you pay now (INR per month)" value={finance.monthlyRent ?? 0} onChange={(n) => onChange({ monthlyRent: n })} hint="Used for the waiting-period cost" />
          </div>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 border-t border-[var(--border)] pt-3 text-xs sm:grid-cols-2">
        <label className="space-y-1">
          <span className="flex justify-between font-medium text-[var(--text-secondary)]"><span>Interest rate</span><span className="font-mono font-semibold text-[var(--primary-strong)]">{finance.ratePct}%</span></span>
          <input type="range" min={6} max={13} step={0.1} value={finance.ratePct} onChange={(e) => onChange({ ratePct: Number(e.target.value) })} className="w-full accent-[var(--primary-strong)]" />
        </label>
        <label className="space-y-1">
          <span className="flex justify-between font-medium text-[var(--text-secondary)]"><span>Tenure</span><span className="font-mono font-semibold text-[var(--primary-strong)]">{finance.tenureYears} yrs</span></span>
          <input type="range" min={5} max={30} step={1} value={finance.tenureYears} onChange={(e) => onChange({ tenureYears: Number(e.target.value) })} className="w-full accent-[var(--primary-strong)]" />
        </label>
      </div>
      <p className="text-[11px] text-[var(--text-muted)]">Stays on this device. Never sent to our servers unless you choose to share a summary with an advisor.</p>
    </div>
  )
}
