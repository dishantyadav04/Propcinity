'use client'

import Link from 'next/link'
import {
  CheckCircle2,
  Landmark,
  MessageSquareText,
  PhoneCall,
  ShieldCheck,
} from 'lucide-react'
import type { ProductQuote } from '@/lib/finance-engine'
import { formatINR } from '@/lib/finance-calculations'
import type { LoanGoal } from './LoanProfileBar'

interface LoanAdvisorRailProps {
  goal: LoanGoal
  loanAmount: number
  tenureYears: number
  selectedBank: ProductQuote | null
  docReadinessPct: number
  onRequestCallback: (source: string) => void
}

const AI_LOAN_PROMPTS = [
  'Compare SBI vs HDFC home loan for a 7-year holding period',
  'Should I choose Pre-EMI or Full EMI for an under-construction Pune flat?',
  'How much stamp duty and GST do I pay on a 90L Pune apartment?',
] as const

export default function LoanAdvisorRail({
  goal,
  loanAmount,
  tenureYears,
  selectedBank,
  docReadinessPct,
  onRequestCallback,
}: LoanAdvisorRailProps) {
  return (
    <aside aria-label="Loan Advisor Desk summary" className="space-y-4">
      {/* Active Loan Plan Card */}
      <div className="rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)] sm:p-5">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Your Active Loan Plan
          </p>
          <span className="rounded-[var(--radius-xs)] bg-[var(--primary-light)] px-2 py-0.5 text-[11px] font-bold text-[var(--primary-strong)]">
            {goal === 'balance_transfer' ? 'Balance Transfer' : 'New Sanction'}
          </span>
        </div>

        <dl className="mt-3 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--text-muted)]">Loan target</dt>
            <dd className="font-mono font-bold text-[var(--text-primary)]">
              {formatINR(loanAmount)} · {tenureYears} yrs
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--text-muted)]">Selected lender</dt>
            <dd className="flex items-center gap-1 font-bold text-[var(--text-primary)]">
              <Landmark className="h-3.5 w-3.5 text-[var(--primary-strong)]" aria-hidden="true" />
              <span className="truncate max-w-[155px]">
                {selectedBank ? selectedBank.bankName : 'Top ranked lender'}
              </span>
            </dd>
          </div>
          {selectedBank && (
            <>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--text-muted)]">Indicative rate</dt>
                <dd className="font-mono font-bold text-[var(--primary-strong)]">{selectedBank.ratePct}% p.a.</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--text-muted)]">Est. Monthly EMI</dt>
                <dd className="font-mono font-bold text-[var(--text-primary)]">{formatINR(selectedBank.emi)}/mo</dd>
              </div>
            </>
          )}
          <div className="flex items-center justify-between gap-2">
            <dt className="text-[var(--text-muted)]">Docs readiness</dt>
            <dd className="font-mono font-bold text-[var(--success)]">{docReadinessPct}% ready</dd>
          </div>
        </dl>

        <div className="mt-4 space-y-2">
          <Link
            href={`/loans/apply?amount=${encodeURIComponent(String(loanAmount))}`}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--primary-hover)]"
          >
            <span>Check offers by APR &amp; apply</span>
          </Link>
          <button
            type="button"
            onClick={() =>
              onRequestCallback(
                selectedBank ? `loans_advisor_rail_${selectedBank.productId}` : `loans_advisor_rail_${goal}`,
              )
            }
            className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            <span>
              {selectedBank ? `Request ${selectedBank.bankName} sanction call` : 'Request Free Loan Consultation'}
            </span>
          </button>
          <p className="inline-flex items-start gap-1.5 text-[11px] leading-snug text-[var(--text-muted)]">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
            <span>Zero brokerage. We share your finance summary only if you opt in on the callback sheet.</span>
          </p>
        </div>
      </div>

      {/* Contextual AI Loan Advisor Card */}
      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="mb-2.5 flex items-center gap-2">
          <MessageSquareText className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
          <h3 className="text-xs font-bold text-[var(--text-primary)]">Ask Propcinity AI Loan Advisor</h3>
        </div>
        <div className="space-y-1.5">
          {AI_LOAN_PROMPTS.map((q) => (
            <Link
              key={q}
              href={`/ai-chat?q=${encodeURIComponent(q)}`}
              className="block rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
            >
              {q}
            </Link>
          ))}
        </div>
      </div>

      {/* Consultant Trust Note */}
      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--background)] p-3.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
        <p className="flex items-center gap-1.5 font-semibold text-[var(--text-secondary)]">
          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden="true" />
          Estimates only · Independent Loan Advisor
        </p>
        <p className="mt-1">
          Interest rates, fees, and sanction eligibility are indicative estimates based on published lender sheets and RBI LTV/FOIR rules. Final sanction terms are decided solely by the lender.
        </p>
      </div>
    </aside>
  )
}
