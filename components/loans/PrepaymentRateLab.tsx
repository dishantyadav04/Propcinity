'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Calculator, Flame, TrendingDown } from 'lucide-react'
import { emiExact, simulatePrepayment } from '@/lib/finance-engine'
import { buildAmortisationSchedule } from '@/lib/loans-helpers'
import { calculateEMI, formatINR, formatIndianNumber } from '@/lib/finance-calculations'

interface PrepaymentRateLabProps {
  loanAmount: number
  onLoanAmountChange: (amount: number) => void
  ratePct: number
  onRatePctChange: (rate: number) => void
  tenureYears: number
  onTenureYearsChange: (years: number) => void
  monthlyIncome: number
  existingEmis: number
}

export default function PrepaymentRateLab({
  loanAmount,
  onLoanAmountChange,
  ratePct,
  onRatePctChange,
  tenureYears,
  onTenureYearsChange,
  monthlyIncome,
  existingEmis,
}: PrepaymentRateLabProps) {
  const [extraMonthly, setExtraMonthly] = useState(5_000)
  const [oneExtraEmiYearly, setOneExtraEmiYearly] = useState(false)
  const [lumpSum, setLumpSum] = useState(0)
  const [showAllYears, setShowAllYears] = useState(false)

  const months = Math.round(tenureYears * 12)

  const base = useMemo(() => {
    const exact = emiExact(loanAmount, ratePct, months)
    const emi = Math.round(exact)
    const total = Math.round(exact * months)
    const interest = Math.max(0, total - loanAmount)
    const principalPct = total > 0 ? Math.round((loanAmount / total) * 100) : 50
    return { emi, total, interest, principalPct }
  }, [loanAmount, ratePct, months])

  const effectiveExtraMonthly = extraMonthly + (oneExtraEmiYearly ? Math.round(base.emi / 12) : 0)

  const prepayResult = useMemo(
    () => simulatePrepayment(loanAmount, ratePct, months, effectiveExtraMonthly, lumpSum),
    [loanAmount, ratePct, months, effectiveExtraMonthly, lumpSum],
  )

  const rateShocks = useMemo(
    () =>
      [0.5, 1.0, 1.5].map((delta) => {
        const shockedRate = Math.round((ratePct + delta) * 100) / 100
        const shockedEmi = calculateEMI(loanAmount, shockedRate, months)
        const emiJump = Math.max(0, shockedEmi - base.emi)
        const foirPct =
          monthlyIncome > 0 ? Math.round(((shockedEmi + existingEmis) / monthlyIncome) * 100) : null
        return { delta, shockedRate, shockedEmi, emiJump, foirPct }
      }),
    [loanAmount, ratePct, months, base.emi, monthlyIncome, existingEmis],
  )

  const schedule = useMemo(
    () => buildAmortisationSchedule(loanAmount, ratePct, tenureYears),
    [loanAmount, ratePct, tenureYears],
  )

  const visibleSchedule = showAllYears ? schedule : schedule.slice(0, 5)
  const savedYears = Math.floor(prepayResult.monthsSaved / 12)
  const savedRemMonths = prepayResult.monthsSaved % 12

  return (
    <div className="space-y-4">
      {/* EMI + Prepayment Simulator */}
      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              className="text-base font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              EMI, Prepayment &amp; Interest-Savings Lab
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Test how extra monthly payments, 1 extra EMI/year, or a lump sum slashes your loan tenure (0% RBI penalty on floating loans).
            </p>
          </div>
          <Link href="/loans/emi-calculator" className="text-xs font-semibold text-[var(--primary-strong)] hover:underline">
            Standalone EMI tool
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Controls */}
          <div className="space-y-4 lg:col-span-6">
            <label className="block space-y-1 text-xs">
              <span className="flex justify-between font-semibold text-[var(--text-primary)]">
                <span>Loan amount</span>
                <span className="font-mono font-bold text-[var(--primary-strong)]">{formatINR(loanAmount)}</span>
              </span>
              <input
                type="range"
                min={500_000}
                max={50_000_000}
                step={100_000}
                value={Math.min(50_000_000, Math.max(500_000, loanAmount))}
                onChange={(e) => onLoanAmountChange(Number(e.target.value))}
                className="w-full accent-[var(--primary-strong)]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs">
                <span className="flex justify-between font-semibold text-[var(--text-primary)]">
                  <span>Rate (% p.a.)</span>
                  <span className="font-mono font-bold text-[var(--primary-strong)]">{ratePct}%</span>
                </span>
                <input
                  type="range"
                  min={6.5}
                  max={12.5}
                  step={0.05}
                  value={ratePct}
                  onChange={(e) => onRatePctChange(Number(e.target.value))}
                  className="w-full accent-[var(--primary-strong)]"
                />
              </label>

              <label className="block space-y-1 text-xs">
                <span className="flex justify-between font-semibold text-[var(--text-primary)]">
                  <span>Tenure</span>
                  <span className="font-mono font-bold text-[var(--primary-strong)]">{tenureYears} yrs</span>
                </span>
                <input
                  type="range"
                  min={5}
                  max={30}
                  step={1}
                  value={tenureYears}
                  onChange={(e) => onTenureYearsChange(Number(e.target.value))}
                  className="w-full accent-[var(--primary-strong)]"
                />
              </label>
            </div>

            {/* Prepayment Inputs */}
            <div className="space-y-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3.5">
              <p className="text-xs font-bold text-[var(--text-primary)]">Prepayment Strategy</p>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1 text-xs">
                  <span className="block font-medium text-[var(--text-secondary)]">Extra monthly (INR)</span>
                  <input
                    inputMode="numeric"
                    value={formatIndianNumber(extraMonthly)}
                    placeholder="e.g. 5,000"
                    onChange={(e) => setExtraMonthly(Math.min(500_000, Number(e.target.value.replace(/\D/g, '')) || 0))}
                    className="min-h-9 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 font-mono text-sm text-[var(--text-primary)]"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="block font-medium text-[var(--text-secondary)]">One-time lump sum (INR)</span>
                  <input
                    inputMode="numeric"
                    value={formatIndianNumber(lumpSum)}
                    placeholder="e.g. 3,00,000"
                    onChange={(e) => setLumpSum(Math.min(loanAmount, Number(e.target.value.replace(/\D/g, '')) || 0))}
                    className="min-h-9 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 font-mono text-sm text-[var(--text-primary)]"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={() => setOneExtraEmiYearly((v) => !v)}
                aria-pressed={oneExtraEmiYearly}
                className={`flex min-h-9 w-full cursor-pointer items-center justify-between rounded-[var(--radius-xs)] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  oneExtraEmiYearly
                    ? 'border-[var(--success)] bg-[var(--success-light)] text-[var(--success)]'
                    : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-secondary)]'
                }`}
              >
                <span>Pay 1 extra EMI every year (bonus strategy)</span>
                <span className="font-mono text-[11px]">{oneExtraEmiYearly ? 'ACTIVE' : 'OFF'}</span>
              </button>
            </div>
          </div>

          {/* Live Output */}
          <div className="space-y-3 lg:col-span-6">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3.5">
                <p className="text-xs text-[var(--text-muted)]">Base Monthly EMI</p>
                <p className="mt-1 font-mono text-2xl font-bold text-[var(--text-primary)]">{formatINR(base.emi)}</p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  Total payable: {formatINR(base.total)}
                </p>
              </div>
              <div className="rounded-[var(--radius-sm)] border border-[var(--success)]/30 bg-[var(--success-light)] p-3.5">
                <p className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--success)]">
                  <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                  Interest Saved
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-[var(--success)]">
                  {formatINR(prepayResult.interestSaved)}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                  {prepayResult.monthsSaved > 0
                    ? `Loan closes ${savedYears > 0 ? `${savedYears}y ` : ''}${savedRemMonths}m earlier`
                    : 'Add extra payment to see savings'}
                </p>
              </div>
            </div>

            {/* Principal vs Interest Visual Bar */}
            <div className="space-y-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3.5">
              <div className="flex justify-between text-xs font-semibold text-[var(--text-secondary)]">
                <span>Principal ({base.principalPct}%): {formatINR(loanAmount)}</span>
                <span>Interest ({100 - base.principalPct}%): {formatINR(base.interest)}</span>
              </div>
              <div className="flex h-3 w-full overflow-hidden rounded-[2px] bg-[var(--surface-raised)]">
                <div className="bg-[var(--surface-dark)]" style={{ width: `${base.principalPct}%` }} />
                <div className="bg-[var(--primary)]" style={{ width: `${100 - base.principalPct}%` }} />
              </div>
            </div>

            {/* RBI Repo Rate-Shock Stress Test */}
            <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3.5">
              <div className="mb-2 flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-[var(--warning)]" aria-hidden="true" />
                <h3 className="text-xs font-bold text-[var(--text-primary)]">
                  RBI Repo Rate-Shock Stress Test
                </h3>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {rateShocks.map((s) => (
                  <div key={s.delta} className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-2">
                    <p className="font-mono text-[11px] font-bold text-[var(--warning)]">+{s.delta}% ({s.shockedRate}%)</p>
                    <p className="mt-0.5 font-mono text-xs font-bold text-[var(--text-primary)]">{formatINR(s.shockedEmi)}</p>
                    <p className="text-[10px] text-[var(--text-muted)]">+{formatINR(s.emiJump)}/mo</p>
                    {s.foirPct != null && s.foirPct > 50 && (
                      <p className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] font-semibold text-[var(--danger)]">
                        <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                        FOIR {s.foirPct}%
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Yearly Amortization Schedule */}
      {schedule.length > 0 && (
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Year-by-Year Amortization Schedule</h3>
            </div>
            {schedule.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllYears((v) => !v)}
                className="cursor-pointer text-xs font-semibold text-[var(--primary-strong)] hover:underline"
              >
                {showAllYears ? 'Show first 5 years' : `Show all ${schedule.length} years`}
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-[var(--text-muted)]">
                  <th className="py-2 pr-3 font-semibold">Year</th>
                  <th className="px-3 py-2 font-semibold">Principal Paid</th>
                  <th className="px-3 py-2 font-semibold">Interest Paid</th>
                  <th className="px-3 py-2 font-semibold">Split</th>
                  <th className="py-2 pl-3 text-right font-semibold">Closing Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {visibleSchedule.map((row) => {
                  const totalYr = row.principalPaid + row.interestPaid
                  const pPct = totalYr > 0 ? Math.round((row.principalPaid / totalYr) * 100) : 50
                  return (
                    <tr key={row.year}>
                      <td className="py-2 pr-3 font-mono font-bold text-[var(--text-primary)]">Yr {row.year}</td>
                      <td className="px-3 py-2 font-mono text-[var(--text-primary)]">{formatINR(row.principalPaid)}</td>
                      <td className="px-3 py-2 font-mono text-[var(--primary-strong)]">{formatINR(row.interestPaid)}</td>
                      <td className="px-3 py-2">
                        <div className="flex h-2 w-24 overflow-hidden rounded-[2px] bg-[var(--surface-raised)]">
                          <div className="bg-[var(--surface-dark)]" style={{ width: `${pPct}%` }} />
                          <div className="bg-[var(--primary)]" style={{ width: `${100 - pPct}%` }} />
                        </div>
                      </td>
                      <td className="py-2 pl-3 text-right font-mono font-semibold text-[var(--text-primary)]">
                        {formatINR(row.closingBalance)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
