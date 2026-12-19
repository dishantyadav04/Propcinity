'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Compass, Scale } from 'lucide-react'
import { incomeBasedLoan, maxAffordablePrice, maxTenureMonths } from '@/lib/finance-engine'
import { calculateEMI, formatINR } from '@/lib/finance-calculations'
import { ltvForPrice } from '@/lib/cost-of-ownership'
import { exploreBudgetHref } from '@/lib/loans-helpers'
import { useFinanceProfile } from '@/hooks/useFinanceProfile'
import FinanceProfileForm from '@/components/finance/FinanceProfileForm'

export default function AffordabilityCalculatorClient() {
  const { finance, update, ready } = useFinanceProfile()
  const [readyToMove, setReadyToMove] = useState(false)

  const result = useMemo(() => {
    if (!ready) return null
    const maxMonths = maxTenureMonths(finance)
    const months = Math.min(Math.round(finance.tenureYears * 12), maxMonths)
    if (months <= 0) {
      return {
        months: 0,
        maxPrice: 0,
        comfortablePrice: 0,
        eligibleLoan: 0,
        emi: 0,
      }
    }

    const maxPrice = maxAffordablePrice(finance, {
      ratePct: finance.ratePct,
      tenureYears: finance.tenureYears,
      readyToMove,
    })
    const comfortablePrice = Math.floor((maxPrice * 0.85) / 100_000) * 100_000
    const incomeLoan = incomeBasedLoan(finance, finance.ratePct, months)
    const ltvLoan = maxPrice > 0 ? Math.round(maxPrice * ltvForPrice(maxPrice)) : 0
    const eligibleLoan = Math.max(0, Math.min(incomeLoan, ltvLoan))
    const emi = calculateEMI(eligibleLoan, finance.ratePct, months)

    return {
      months,
      maxPrice,
      comfortablePrice,
      eligibleLoan,
      emi,
    }
  }, [finance, ready, readyToMove])

  const exploreHref = result && result.maxPrice > 0 ? exploreBudgetHref(result.maxPrice) : '/explore'

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <section className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-white p-5 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]">
            Your financial profile
          </h2>
          <div
            role="group"
            aria-label="Property construction stage"
            className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface-raised)] p-0.5 text-xs font-bold"
          >
            <button
              type="button"
              onClick={() => setReadyToMove(false)}
              aria-pressed={!readyToMove}
              className={`rounded-full px-3 py-1 transition-colors ${
                !readyToMove ? 'bg-[var(--primary)] text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              Under construction
            </button>
            <button
              type="button"
              onClick={() => setReadyToMove(true)}
              aria-pressed={readyToMove}
              className={`rounded-full px-3 py-1 transition-colors ${
                readyToMove ? 'bg-[var(--primary)] text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              Ready to move
            </button>
          </div>
        </div>
        <FinanceProfileForm finance={finance} onChange={update} />
      </section>

      <section
        aria-live="polite"
        className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-white p-5 lg:col-span-5"
      >
        <h2 className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]">
          What you can afford
        </h2>

        {!result ? (
          <p className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface-raised)] p-4 text-sm text-[var(--text-secondary)]">
            Enter your monthly income, age, and available savings to see your affordable property range, loan limit, and estimated EMI.
          </p>
        ) : result.months === 0 || result.maxPrice <= 0 ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <p className="font-bold">Unable to compute an affordable budget with these inputs.</p>
            <p className="mt-1 text-xs">
              Check your age, credit score band, existing EMIs, or add savings for down payment and taxes.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-light)]/35 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Estimated affordable home price
              </p>
              <p
                className="mt-1 text-2xl font-black text-[var(--primary-strong)] sm:text-3xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {result.comfortablePrice > 0 && result.comfortablePrice < result.maxPrice
                  ? `${formatINR(result.comfortablePrice)} - ${formatINR(result.maxPrice)}`
                  : formatINR(result.maxPrice)}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Includes Maharashtra stamp duty, registration, legal costs{readyToMove ? '' : ', and standard GST'}.
              </p>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-[var(--surface-raised)] p-3">
                <dt className="text-xs text-[var(--text-muted)]">Estimated loan</dt>
                <dd className="font-bold text-[var(--text-primary)]">{formatINR(result.eligibleLoan)}</dd>
              </div>
              <div className="rounded-lg bg-[var(--surface-raised)] p-3">
                <dt className="text-xs text-[var(--text-muted)]">Monthly EMI</dt>
                <dd className="font-bold text-[var(--text-primary)]">{formatINR(result.emi)}/mo</dd>
              </div>
              <div className="rounded-lg bg-[var(--surface-raised)] p-3">
                <dt className="text-xs text-[var(--text-muted)]">Tenure used</dt>
                <dd className="font-bold text-[var(--text-primary)]">
                  {Math.round(result.months / 12)} yrs
                </dd>
              </div>
              <div className="rounded-lg bg-[var(--surface-raised)] p-3">
                <dt className="text-xs text-[var(--text-muted)]">Savings put in</dt>
                <dd className="font-bold text-[var(--text-primary)]">{formatINR(finance.savings)}</dd>
              </div>
            </dl>

            <div className="flex flex-col gap-2 pt-1">
              <Link
                href={exploreHref}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--primary)] px-4 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-95"
              >
                <Compass className="h-4 w-4" aria-hidden="true" />
                Browse homes in this budget
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/loans/compare"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-white px-4 py-2.5 text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
              >
                <Scale className="h-4 w-4" aria-hidden="true" />
                Compare bank rates for this loan
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
