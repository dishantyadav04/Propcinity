'use client'

import { useState } from 'react'
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Landmark,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react'
import type { CreditBand, EmploymentType } from '@/lib/finance-engine'
import type { StoredFinance } from '@/lib/finance-profile'
import type { ConsultantDiagnosis, LoanBoosterSuggestion } from '@/lib/loans-helpers'
import { formatINR, formatIndianNumber } from '@/lib/finance-calculations'

export type LoanGoal = 'new_loan' | 'balance_transfer'

const LOAN_PRESETS = [
  { label: '35 L', value: 3_500_000 },
  { label: '50 L', value: 5_000_000 },
  { label: '75 L', value: 7_500_000 },
  { label: '1 Cr', value: 10_000_000 },
  { label: '1.5 Cr', value: 15_000_000 },
] as const

const CREDIT_PILLS: { value: CreditBand; label: string }[] = [
  { value: 'excellent', label: '750+' },
  { value: 'good', label: '700-749' },
  { value: 'fair', label: '650-699' },
  { value: 'unknown', label: 'Unsure' },
]

interface LoanProfileBarProps {
  goal: LoanGoal
  onGoalChange: (goal: LoanGoal) => void
  loanAmount: number
  onLoanAmountChange: (amount: number) => void
  finance: StoredFinance
  onUpdateFinance: (patch: Partial<StoredFinance>) => void
  womanCoApplicant: boolean
  onToggleWomanCoApplicant: () => void
  diagnosis: ConsultantDiagnosis
  lowestRate: number | null
  bankCount: number
  onApplyBooster: (booster: LoanBoosterSuggestion) => void
}

const VERDICT_STYLE: Record<
  ConsultantDiagnosis['tier'],
  { badge: string; border: string; bg: string; label: string }
> = {
  strong: {
    badge: 'bg-[var(--success)] text-white',
    border: 'border-[var(--success)]/30',
    bg: 'bg-[var(--success-light)]',
    label: 'Strong Sanction Fit',
  },
  moderate: {
    badge: 'bg-[var(--warning)] text-white',
    border: 'border-[var(--warning)]/35',
    bg: 'bg-[var(--warning-light)]',
    label: 'Sanctionable · Tight',
  },
  needs_action: {
    badge: 'bg-[var(--danger)] text-white',
    border: 'border-[var(--danger)]/35',
    bg: 'bg-[var(--danger-light)]',
    label: 'Needs Booster',
  },
  incomplete: {
    badge: 'bg-[var(--surface-dark)] text-white',
    border: 'border-[var(--border-strong)]',
    bg: 'bg-[var(--background)]',
    label: 'Enter Profile',
  },
}

export default function LoanProfileBar({
  goal,
  onGoalChange,
  loanAmount,
  onLoanAmountChange,
  finance,
  onUpdateFinance,
  womanCoApplicant,
  onToggleWomanCoApplicant,
  diagnosis,
  lowestRate,
  bankCount,
  onApplyBooster,
}: LoanProfileBarProps) {
  const [showAdvanced, setShowAdvanced] = useState(false)
  const vStyle = VERDICT_STYLE[diagnosis.tier]

  return (
    <section
      aria-label="Borrower profile and loan advisor verdict"
      className="border-b border-[var(--border)] bg-[var(--surface)]"
    >
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-4 sm:px-6 sm:py-5">
        {/* Top Functional Desk Bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              className="text-lg font-bold tracking-tight text-[var(--text-primary)] sm:text-xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Home Loan Advisor Desk
            </h1>
            <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--success)]/30 bg-[var(--success-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--success)]">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              No CIBIL pull · Private on device
            </span>
          </div>

          {/* Primary Loan Intent Switcher */}
          <div
            role="group"
            aria-label="Loan goal"
            className="inline-flex self-start rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] p-1"
          >
            <button
              type="button"
              onClick={() => onGoalChange('new_loan')}
              aria-pressed={goal === 'new_loan'}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] px-3 text-xs font-semibold transition-colors ${
                goal === 'new_loan'
                  ? 'bg-[var(--surface-dark)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
              New Home Loan
            </button>
            <button
              type="button"
              onClick={() => onGoalChange('balance_transfer')}
              aria-pressed={goal === 'balance_transfer'}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] px-3 text-xs font-semibold transition-colors ${
                goal === 'balance_transfer'
                  ? 'bg-[var(--surface-dark)] text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Balance Transfer
            </button>
          </div>
        </div>

        {/* Live Borrower Inputs Strip */}
        <div className="rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--background)] p-3.5 sm:p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
            {/* Loan Needed */}
            <div className="space-y-1.5 lg:col-span-4">
              <label className="block space-y-1 text-xs">
                <span className="flex items-center justify-between font-semibold text-[var(--text-primary)]">
                  <span>{goal === 'balance_transfer' ? 'Outstanding loan (INR)' : 'Target loan amount (INR)'}</span>
                  <span className="font-mono font-bold text-[var(--primary-strong)]">{formatINR(loanAmount)}</span>
                </span>
                <input
                  inputMode="numeric"
                  value={formatIndianNumber(loanAmount)}
                  placeholder="e.g. 50,00,000"
                  onChange={(e) =>
                    onLoanAmountChange(Math.min(200_000_000, Number(e.target.value.replace(/\D/g, '')) || 0))
                  }
                  className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 font-mono text-sm font-semibold text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20"
                />
              </label>
              <div className="flex flex-wrap gap-1">
                {LOAN_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => onLoanAmountChange(preset.value)}
                    aria-pressed={loanAmount === preset.value}
                    className={`min-h-7 cursor-pointer rounded-[var(--radius-xs)] border px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
                      loanAmount === preset.value
                        ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Monthly Income + Savings */}
            <div className="grid grid-cols-2 gap-2.5 lg:col-span-4">
              <label className="space-y-1 text-xs">
                <span className="block font-semibold text-[var(--text-primary)]">Monthly income</span>
                <input
                  inputMode="numeric"
                  placeholder="e.g. 1,50,000"
                  value={formatIndianNumber(finance.monthlyIncome)}
                  onChange={(e) =>
                    onUpdateFinance({ monthlyIncome: Number(e.target.value.replace(/\D/g, '')) || 0 })
                  }
                  className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 font-mono text-sm text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20"
                />
                <span className="block text-[11px] text-[var(--text-muted)]">Net take-home</span>
              </label>
              <label className="space-y-1 text-xs">
                <span className="block font-semibold text-[var(--text-primary)]">Savings / Cash</span>
                <input
                  inputMode="numeric"
                  placeholder="e.g. 20,00,000"
                  value={formatIndianNumber(finance.savings)}
                  onChange={(e) =>
                    onUpdateFinance({ savings: Number(e.target.value.replace(/\D/g, '')) || 0 })
                  }
                  className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 font-mono text-sm text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20"
                />
                <span className="block text-[11px] text-[var(--text-muted)]">For downpayment</span>
              </label>
            </div>

            {/* CIBIL + Age/Tenure */}
            <div className="space-y-2 lg:col-span-4">
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1 text-xs">
                  <span className="block font-semibold text-[var(--text-primary)]">Age</span>
                  <input
                    inputMode="numeric"
                    placeholder="32"
                    value={finance.age ? String(finance.age) : ''}
                    onChange={(e) => onUpdateFinance({ age: Number(e.target.value.replace(/\D/g, '')) || 0 })}
                    className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-sm text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:outline-none"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="block font-semibold text-[var(--text-primary)]">Tenure</span>
                  <select
                    value={finance.tenureYears}
                    onChange={(e) => onUpdateFinance({ tenureYears: Number(e.target.value) })}
                    className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-1.5 font-mono text-sm text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:outline-none"
                  >
                    {[10, 15, 20, 25, 30].map((y) => (
                      <option key={y} value={y}>
                        {y} yrs
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span className="block font-semibold text-[var(--text-primary)]">Existing EMIs</span>
                  <input
                    inputMode="numeric"
                    placeholder="0"
                    value={formatIndianNumber(finance.existingEmis)}
                    onChange={(e) =>
                      onUpdateFinance({ existingEmis: Number(e.target.value.replace(/\D/g, '')) || 0 })
                    }
                    className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-sm text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:outline-none"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-1 gap-1" role="group" aria-label="CIBIL score band">
                  {CREDIT_PILLS.map((pill) => (
                    <button
                      key={pill.value}
                      type="button"
                      onClick={() => onUpdateFinance({ creditBand: pill.value })}
                      aria-pressed={finance.creditBand === pill.value}
                      className={`min-h-7 flex-1 cursor-pointer rounded-[var(--radius-xs)] border px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${
                        finance.creditBand === pill.value
                          ? 'border-[var(--primary-strong)] bg-[var(--primary-strong)] text-white'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  aria-expanded={showAdvanced}
                  className="inline-flex min-h-7 shrink-0 cursor-pointer items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                  <span>More</span>
                  {showAdvanced ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </button>
              </div>
            </div>
          </div>

          {/* Expandable Co-Applicant, Employment, Rent & Woman Concession row */}
          {showAdvanced && (
            <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[var(--border)] pt-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1 text-xs">
                <span className="block font-semibold text-[var(--text-primary)]">Co-applicant monthly income</span>
                <input
                  inputMode="numeric"
                  placeholder="e.g. 60,000"
                  value={formatIndianNumber(finance.coApplicantIncome ?? 0)}
                  onChange={(e) =>
                    onUpdateFinance({ coApplicantIncome: Number(e.target.value.replace(/\D/g, '')) || 0 })
                  }
                  className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 font-mono text-sm text-[var(--text-primary)]"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="block font-semibold text-[var(--text-primary)]">Current monthly rent (for UC carry)</span>
                <input
                  inputMode="numeric"
                  placeholder="e.g. 28,000"
                  value={formatIndianNumber(finance.monthlyRent ?? 0)}
                  onChange={(e) =>
                    onUpdateFinance({ monthlyRent: Number(e.target.value.replace(/\D/g, '')) || 0 })
                  }
                  className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 font-mono text-sm text-[var(--text-primary)]"
                />
              </label>

              <div className="space-y-1 text-xs">
                <span className="block font-semibold text-[var(--text-primary)]">Employment type</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    ['salaried', 'Salaried'],
                    ['self_employed', 'Self-emp.'],
                  ] as [EmploymentType, string][]).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onUpdateFinance({ employment: val })}
                      aria-pressed={finance.employment === val}
                      className={`min-h-10 cursor-pointer rounded-[var(--radius-xs)] border px-2 text-xs font-semibold transition-colors ${
                        finance.employment === val
                          ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1 text-xs">
                <span className="block font-semibold text-[var(--text-primary)]">Rate concession</span>
                <button
                  type="button"
                  onClick={onToggleWomanCoApplicant}
                  aria-pressed={womanCoApplicant}
                  className={`flex min-h-10 w-full cursor-pointer items-center justify-between rounded-[var(--radius-xs)] border px-3 text-xs font-semibold transition-colors ${
                    womanCoApplicant
                      ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  <span>Woman co-applicant</span>
                  <span className="font-mono text-[11px]">{womanCoApplicant ? '-0.05% ON' : 'OFF'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Live Consultant Verdict + KPIs + Actionable Boosters */}
        <div
          aria-live="polite"
          className={`rounded-[var(--radius)] border p-3.5 sm:p-4 ${vStyle.border} ${vStyle.bg}`}
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1 rounded-[var(--radius-xs)] px-2 py-0.5 text-[11px] font-bold ${vStyle.badge}`}>
                  {diagnosis.tier === 'strong' ? (
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  ) : diagnosis.tier === 'needs_action' ? (
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <TrendingUp className="h-3 w-3" aria-hidden="true" />
                  )}
                  {vStyle.label}
                </span>
                <p className="text-sm font-bold text-[var(--text-primary)]">{diagnosis.headline}</p>
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{diagnosis.summary}</p>
            </div>

            {/* 4 Consultant Live Metrics */}
            <dl className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                <dt className="text-[11px] text-[var(--text-muted)]">Max eligible loan</dt>
                <dd className="mt-0.5 font-mono text-sm font-bold text-[var(--primary-strong)]">
                  {diagnosis.eligibleLoan > 0 ? formatINR(diagnosis.eligibleLoan) : '--'}
                </dd>
              </div>
              <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                <dt className="text-[11px] text-[var(--text-muted)]">Max home budget</dt>
                <dd className="mt-0.5 font-mono text-sm font-bold text-[var(--text-primary)]">
                  {diagnosis.maxHomeBudget > 0 ? formatINR(diagnosis.maxHomeBudget) : '--'}
                </dd>
              </div>
              <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                <dt className="text-[11px] text-[var(--text-muted)]">Est. target EMI</dt>
                <dd className="mt-0.5 font-mono text-sm font-bold text-[var(--text-primary)]">
                  {diagnosis.targetEmi > 0 ? `${formatINR(diagnosis.targetEmi)}/mo` : '--'}
                </dd>
              </div>
              <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
                <dt className="text-[11px] text-[var(--text-muted)]">Best rate ({bankCount} banks)</dt>
                <dd className="mt-0.5 font-mono text-sm font-bold text-[var(--success)]">
                  {lowestRate != null ? `${lowestRate}% p.a.` : 'Live DB'}
                </dd>
              </div>
            </dl>
          </div>

          {/* 1-Tap What-If Boosters */}
          {diagnosis.boosters.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border)]/80 pt-2.5">
              <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Advisor boosters:
              </span>
              {diagnosis.boosters.map((booster) => (
                <button
                  key={booster.id}
                  type="button"
                  onClick={() => onApplyBooster(booster)}
                  title={booster.detail}
                  className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
                >
                  <span>{booster.title}</span>
                  <span className="rounded bg-[var(--success-light)] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--success)]">
                    {booster.impactLabel}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
