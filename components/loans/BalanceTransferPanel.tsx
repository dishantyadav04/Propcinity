'use client'

import { useMemo, useState } from 'react'
import { ArrowRightLeft, CheckCircle2, Landmark, TrendingDown } from 'lucide-react'
import type { BankProduct, FinanceProfile } from '@/lib/finance-engine'
import { simulateBalanceTransfer, type BalanceTransferQuote } from '@/lib/loans-helpers'
import { formatINR, formatIndianNumber } from '@/lib/finance-calculations'

interface BalanceTransferPanelProps {
  outstandingLoan: number
  onOutstandingLoanChange: (amount: number) => void
  profile: FinanceProfile
  products: BankProduct[]
  womanCoApplicant: boolean
  onRequestTransfer: (quote: BalanceTransferQuote) => void
}

export default function BalanceTransferPanel({
  outstandingLoan,
  onOutstandingLoanChange,
  profile,
  products,
  womanCoApplicant,
  onRequestTransfer,
}: BalanceTransferPanelProps) {
  const [currentRatePct, setCurrentRatePct] = useState(9.35)
  const [remainingYears, setRemainingYears] = useState(15)
  const [topUpAmount, setTopUpAmount] = useState(0)

  const result = useMemo(
    () =>
      simulateBalanceTransfer({
        outstandingLoan,
        currentRatePct,
        remainingYears,
        topUpAmount,
        womanCoApplicant,
        profile,
        products,
      }),
    [outstandingLoan, currentRatePct, remainingYears, topUpAmount, womanCoApplicant, profile, products],
  )

  const bestQuote = result.quotes[0] ?? null

  return (
    <div className="space-y-4">
      {/* Transfer Inputs Card */}
      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              className="text-base font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Home Loan Balance Transfer &amp; Top-Up Analyzer
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              See exact net interest saved after processing fees &amp; estimated Maharashtra MODT charges.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--text-secondary)]">
            Current EMI: {formatINR(result.currentEmi)}/mo
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-xs">
            <span className="block font-semibold text-[var(--text-primary)]">Outstanding loan (INR)</span>
            <input
              inputMode="numeric"
              value={formatIndianNumber(outstandingLoan)}
              placeholder="e.g. 50,00,000"
              onChange={(e) =>
                onOutstandingLoanChange(Math.min(200_000_000, Number(e.target.value.replace(/\D/g, '')) || 0))
              }
              className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-1.5 font-mono text-sm font-semibold text-[var(--text-primary)]"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-semibold text-[var(--text-primary)]">
              <span>Current interest rate</span>
              <span className="font-mono text-[var(--primary-strong)]">{currentRatePct}%</span>
            </span>
            <input
              type="range"
              min={7.5}
              max={12.5}
              step={0.05}
              value={currentRatePct}
              onChange={(e) => setCurrentRatePct(Number(e.target.value))}
              className="mt-2 w-full accent-[var(--primary-strong)]"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-semibold text-[var(--text-primary)]">
              <span>Remaining tenure</span>
              <span className="font-mono text-[var(--primary-strong)]">{remainingYears} yrs</span>
            </span>
            <input
              type="range"
              min={3}
              max={25}
              step={1}
              value={remainingYears}
              onChange={(e) => setRemainingYears(Number(e.target.value))}
              className="mt-2 w-full accent-[var(--primary-strong)]"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="block font-semibold text-[var(--text-primary)]">Optional top-up (INR)</span>
            <input
              inputMode="numeric"
              value={formatIndianNumber(topUpAmount)}
              placeholder="e.g. 5,00,000"
              onChange={(e) =>
                setTopUpAmount(Math.min(50_000_000, Number(e.target.value.replace(/\D/g, '')) || 0))
              }
              className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-1.5 font-mono text-sm text-[var(--text-primary)]"
            />
          </label>
        </div>

        {/* Top Summary KPI Strip */}
        {bestQuote && (
          <div className="mt-4 grid grid-cols-1 gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3.5 sm:grid-cols-3">
            <div>
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">Best Net Interest Savings</p>
              <p
                className={`mt-0.5 font-mono text-xl font-bold ${
                  bestQuote.netSavings > 0 ? 'text-[var(--success)]' : 'text-[var(--text-secondary)]'
                }`}
              >
                {bestQuote.netSavings > 0 ? formatINR(bestQuote.netSavings) : 'No net gain'}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                With {bestQuote.bankName} at {bestQuote.newRatePct}%
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">Monthly EMI Reduction</p>
              <p className="mt-0.5 font-mono text-xl font-bold text-[var(--primary-strong)]">
                {bestQuote.monthlySaving > 0 ? `${formatINR(bestQuote.monthlySaving)}/mo` : 'Rs 0/mo'}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {bestQuote.rateDropPct > 0 ? `${bestQuote.rateDropPct}% lower rate` : 'Current rate is competitive'}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold text-[var(--text-muted)]">Fee Break-Even Point</p>
              <p className="mt-0.5 font-mono text-xl font-bold text-[var(--text-primary)]">
                {bestQuote.breakEvenMonths != null ? `${bestQuote.breakEvenMonths} months` : 'N/A'}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Est. transfer fees: {formatINR(bestQuote.switchingCost)}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Ranked Balance Transfer Quotes */}
      <div className="space-y-3">
        {result.quotes.length === 0 ? (
          <div className="rounded-[var(--radius)] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center text-xs text-[var(--text-secondary)]">
            Enter an outstanding loan amount to compare balance transfer savings across lenders.
          </div>
        ) : (
          result.quotes.slice(0, 6).map((q, idx) => {
            const worthSwitching = q.netSavings > 50_000
            return (
              <article
                key={q.productId}
                className={`rounded-[var(--radius)] border bg-[var(--surface)] p-4 ${
                  idx === 0 && worthSwitching
                    ? 'border-[var(--success)]/50 shadow-[var(--shadow-sm)]'
                    : 'border-[var(--border)]'
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {q.bankLogoUrl && /^https?:\/\//i.test(q.bankLogoUrl) ? (
                        <img
                          src={q.bankLogoUrl}
                          alt=""
                          className="h-6 w-6 rounded border border-[var(--border)] bg-[var(--surface)] object-contain p-0.5"
                        />
                      ) : (
                        <Landmark className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                      )}
                      <h3 className="text-sm font-bold text-[var(--text-primary)]">{q.bankName}</h3>
                      {worthSwitching ? (
                        <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--success)]/30 bg-[var(--success-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--success)]">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Worth switching
                        </span>
                      ) : (
                        <span className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                          Marginal gain
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">
                      {q.newRatePct}% p.a. ({q.rateDropPct > 0 ? `-${q.rateDropPct}% drop` : 'no drop'}) · Processing{' '}
                      {formatINR(q.processingFee)} + est. MODT {formatINR(q.modtAndLegalEst)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="text-left sm:text-right">
                      <p className="text-[11px] text-[var(--text-muted)]">New EMI{topUpAmount > 0 ? ' (with top-up)' : ''}</p>
                      <p className="font-mono text-sm font-bold text-[var(--text-primary)]">{formatINR(q.newEmi)}/mo</p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="text-[11px] text-[var(--text-muted)]">Net savings</p>
                      <p
                        className={`inline-flex items-center gap-1 font-mono text-sm font-bold ${
                          q.netSavings > 0 ? 'text-[var(--success)]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                        {q.netSavings > 0 ? formatINR(q.netSavings) : 'Rs 0'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRequestTransfer(q)}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--surface-dark)] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--primary-strong)]"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      Start transfer
                    </button>
                  </div>
                </div>
              </article>
            )
          })
        )}
      </div>
    </div>
  )
}
