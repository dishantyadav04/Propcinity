'use client'

import { useMemo, useState } from 'react'
import { emiExact, simulatePrepayment } from '@/lib/finance-engine'
import { formatINR, formatIndianNumber } from '@/lib/finance-calculations'
import { buildAmortisationSchedule, deriveDefaultLoanAmount } from '@/lib/loans-helpers'
import { useFinanceProfile } from '@/hooks/useFinanceProfile'
import { useProjectPriceParam } from '@/hooks/useProjectPriceParam'

export default function EmiCalculatorClient() {
  const { finance, update, ready } = useFinanceProfile()
  const projectPrice = useProjectPriceParam()
  const [loanAmountOverride, setLoanAmountOverride] = useState<number | null>(null)
  const defaultLoanAmount = useMemo(
    () => deriveDefaultLoanAmount(finance, ready, projectPrice),
    [finance, ready, projectPrice],
  )
  const loanAmount = loanAmountOverride ?? defaultLoanAmount
  const setLoanAmount = (next: number) => setLoanAmountOverride(next)
  const [extraMonthly, setExtraMonthly] = useState(0)
  const [lumpSum, setLumpSum] = useState(0)

  const months = Math.round(finance.tenureYears * 12)

  const summary = useMemo(() => {
    const exactEmi = emiExact(loanAmount, finance.ratePct, months)
    const emi = Math.round(exactEmi)
    const totalPayable = Math.round(exactEmi * months)
    const totalInterest = Math.max(0, totalPayable - loanAmount)
    return { emi, totalPayable, totalInterest }
  }, [loanAmount, finance.ratePct, months])

  const prepayment = useMemo(() => {
    if (extraMonthly <= 0 && lumpSum <= 0) return null
    return simulatePrepayment(loanAmount, finance.ratePct, months, extraMonthly, lumpSum)
  }, [loanAmount, finance.ratePct, months, extraMonthly, lumpSum])

  const schedule = useMemo(
    () => buildAmortisationSchedule(loanAmount, finance.ratePct, finance.tenureYears),
    [loanAmount, finance.ratePct, finance.tenureYears],
  )

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-6">
          <h2 className="border-b border-[var(--border)] pb-3 text-sm font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
            Loan parameters
          </h2>

          {projectPrice && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-xs)] border border-[var(--primary-strong)]/25 bg-[var(--primary-light)] px-3 py-2 text-xs text-[var(--text-primary)]">
              <span>
                Prefilled from project price <strong className="font-mono">{formatINR(projectPrice)}</strong>
              </span>
              {loanAmountOverride !== null && (
                <button
                  type="button"
                  onClick={() => setLoanAmountOverride(null)}
                  className="font-semibold text-[var(--primary-strong)] hover:underline"
                >
                  Reset
                </button>
              )}
            </div>
          )}

          <label className="block space-y-1.5 text-xs">
            <span className="flex justify-between font-semibold text-[var(--text-primary)]">
              <span>Loan amount (INR)</span>
              <span className="font-mono font-semibold text-[var(--primary-strong)]">{formatINR(loanAmount)}</span>
            </span>
            <input
              inputMode="numeric"
              value={formatIndianNumber(loanAmount)}
              placeholder="e.g. 50,00,000"
              onChange={(e) => setLoanAmount(Math.min(200_000_000, Number(e.target.value.replace(/\D/g, '')) || 0))}
              className="w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25"
            />
            <input
              type="range"
              min={500_000}
              max={50_000_000}
              step={100_000}
              value={Math.min(50_000_000, Math.max(500_000, loanAmount))}
              onChange={(e) => setLoanAmount(Number(e.target.value))}
              aria-label="Loan amount slider"
              className="w-full accent-[var(--primary-strong)]"
            />
          </label>

          <label className="block space-y-1.5 text-xs">
            <span className="flex justify-between font-semibold text-[var(--text-primary)]">
              <span>Interest rate (% p.a.)</span>
              <span className="font-mono font-semibold text-[var(--primary-strong)]">{finance.ratePct}%</span>
            </span>
            <input
              type="range"
              min={6}
              max={13}
              step={0.1}
              value={finance.ratePct}
              onChange={(e) => update({ ratePct: Number(e.target.value) })}
              className="w-full accent-[var(--primary-strong)]"
            />
          </label>

          <label className="block space-y-1.5 text-xs">
            <span className="flex justify-between font-semibold text-[var(--text-primary)]">
              <span>Tenure</span>
              <span className="font-mono font-semibold text-[var(--primary-strong)]">{finance.tenureYears} yrs</span>
            </span>
            <input
              type="range"
              min={5}
              max={30}
              step={1}
              value={finance.tenureYears}
              onChange={(e) => update({ tenureYears: Number(e.target.value) })}
              className="w-full accent-[var(--primary-strong)]"
            />
          </label>

          <div className="space-y-3 border-t border-[var(--border)] pt-4">
            <h3 className="text-sm font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
              Prepayment simulator
            </h3>
            <label className="block space-y-1 text-xs">
              <span className="flex justify-between font-medium text-[var(--text-secondary)]">
                <span>Extra monthly prepayment</span>
                <span className="font-mono font-semibold text-[var(--text-primary)]">{formatINR(extraMonthly)}/mo</span>
              </span>
              <input
                type="range"
                min={0}
                max={100_000}
                step={1_000}
                value={extraMonthly}
                onChange={(e) => setExtraMonthly(Number(e.target.value))}
                className="w-full accent-[var(--primary-strong)]"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="flex justify-between font-medium text-[var(--text-secondary)]">
                <span>One-time lump sum now</span>
                <span className="font-mono font-semibold text-[var(--text-primary)]">{formatINR(lumpSum)}</span>
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(500_000, Math.round(loanAmount * 0.5))}
                step={50_000}
                value={lumpSum}
                onChange={(e) => setLumpSum(Number(e.target.value))}
                className="w-full accent-[var(--primary-strong)]"
              />
            </label>
          </div>
        </section>

        <section
          aria-live="polite"
          className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-6"
        >
          <h2 className="border-b border-[var(--border)] pb-3 text-sm font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
            Repayment summary
          </h2>

          <div className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--background)] p-5 text-center">
            <p className="text-xs font-semibold text-[var(--text-secondary)]">
              Estimated monthly EMI
            </p>
            <p className="mt-1 font-mono text-3xl font-semibold text-[var(--primary-strong)]">
              {formatINR(summary.emi)}/mo
            </p>
          </div>

          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-3">
              <dt className="text-xs text-[var(--text-muted)]">Principal</dt>
              <dd className="mt-0.5 font-mono font-semibold text-[var(--text-primary)]">{formatINR(loanAmount)}</dd>
            </div>
            <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-3">
              <dt className="text-xs text-[var(--text-muted)]">Total interest</dt>
              <dd className="mt-0.5 font-mono font-semibold text-[var(--text-primary)]">{formatINR(summary.totalInterest)}</dd>
            </div>
            <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-3">
              <dt className="text-xs text-[var(--text-muted)]">Total payable</dt>
              <dd className="mt-0.5 font-mono font-semibold text-[var(--text-primary)]">{formatINR(summary.totalPayable)}</dd>
            </div>
          </dl>

          {prepayment && (
            <div className="rounded-[var(--radius-sm)] border border-[var(--success)]/30 bg-[var(--success-light)] p-4 text-sm text-[var(--text-primary)]">
              <p className="font-bold text-[var(--success)]">With your prepayment plan:</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                You finish <span className="font-mono font-semibold text-[var(--text-primary)]">{Math.floor(prepayment.monthsSaved / 12)} yrs {prepayment.monthsSaved % 12} months</span> earlier
                (new tenure: <span className="font-mono font-semibold text-[var(--text-primary)]">{Math.floor(prepayment.newTenureMonths / 12)} yrs {prepayment.newTenureMonths % 12} mos</span>)
                and save about <strong className="font-mono font-semibold text-[var(--success)]">{formatINR(prepayment.interestSaved)}</strong> in interest.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Yearly amortisation table */}
      {schedule.length > 0 && (
        <section className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="border-b border-[var(--border)] pb-3 text-sm font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
            Yearly amortisation schedule
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="border-b border-[var(--border)] text-xs font-semibold text-[var(--text-muted)]">
                <tr>
                  <th className="py-2 pr-4">Year</th>
                  <th className="py-2 pr-4">Opening balance</th>
                  <th className="py-2 pr-4">Principal paid</th>
                  <th className="py-2 pr-4">Interest paid</th>
                  <th className="py-2">Closing balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {schedule.map((row) => (
                  <tr key={row.year}>
                    <td className="py-2.5 pr-4 font-semibold text-[var(--text-primary)]">Year {row.year}</td>
                    <td className="py-2.5 pr-4 font-mono text-[var(--text-secondary)]">{formatINR(row.openingBalance)}</td>
                    <td className="py-2.5 pr-4 font-mono font-semibold text-[var(--success)]">{formatINR(row.principalPaid)}</td>
                    <td className="py-2.5 pr-4 font-mono text-[var(--text-secondary)]">{formatINR(row.interestPaid)}</td>
                    <td className="py-2.5 font-mono font-semibold text-[var(--text-primary)]">{formatINR(row.closingBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
