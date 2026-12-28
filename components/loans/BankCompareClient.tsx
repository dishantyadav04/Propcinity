'use client'

import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowUpDown, CheckCircle2, ChevronDown, ChevronUp, ExternalLink, Loader2 } from 'lucide-react'
import { FINANCE_DEFAULTS, quoteProducts, type BankProduct, type FinanceProfile, type ProductQuote } from '@/lib/finance-engine'
import { formatINR, formatIndianNumber } from '@/lib/finance-calculations'
import { deriveDefaultLoanAmount, oldestRateMeta } from '@/lib/loans-helpers'
import { useFinanceProfile } from '@/hooks/useFinanceProfile'
import { useGuestMode } from '@/hooks/useGuestMode'
import { useProjectPriceParam } from '@/hooks/useProjectPriceParam'
import FinanceProfileForm from '@/components/finance/FinanceProfileForm'

type SortKey = 'totalCostOverHolding' | 'ratePct' | 'emi' | 'processingFee'

export default function BankCompareClient() {
  const { finance, update, saveToAccount, setSaveToAccount, ready } = useFinanceProfile()
  const { isGuest, isChecking } = useGuestMode()
  const projectPrice = useProjectPriceParam()
  const [loanAmountOverride, setLoanAmountOverride] = useState<number | null>(null)
  const defaultLoanAmount = useMemo(
    () => deriveDefaultLoanAmount(finance, ready, projectPrice),
    [finance, ready, projectPrice],
  )
  const loanAmount = loanAmountOverride ?? defaultLoanAmount
  const setLoanAmount = (next: number) => setLoanAmountOverride(next)
  const [holdingYears, setHoldingYears] = useState(FINANCE_DEFAULTS.holdingYears)
  const [sortKey, setSortKey] = useState<SortKey>('totalCostOverHolding')
  const [sortAsc, setSortAsc] = useState(true)
  const [showProfileForm, setShowProfileForm] = useState(false)

  const [products, setProducts] = useState<BankProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    fetch('/api/loan-products')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('bad status'))))
      .then((d: { products?: BankProduct[] }) => {
        if (alive) setProducts(d.products ?? [])
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  // For visitors who haven't entered an age yet, fall back to age 30 so comparison works out of the box.
  const effectiveProfile: FinanceProfile = useMemo(
    () => ({
      ...finance,
      age: finance.age >= 21 ? finance.age : 30,
    }),
    [finance],
  )

  const comparison = useMemo(
    () => quoteProducts(loanAmount, finance.tenureYears, effectiveProfile, products, FINANCE_DEFAULTS, holdingYears),
    [loanAmount, finance.tenureYears, effectiveProfile, products, holdingYears],
  )

  const sortedQuotes = useMemo(() => {
    const list = [...comparison.quotes]
    list.sort((a: ProductQuote, b: ProductQuote) => {
      const diff = a[sortKey] - b[sortKey]
      return sortAsc ? diff : -diff
    })
    return list
  }, [comparison.quotes, sortKey, sortAsc])

  const rateMeta = useMemo(() => oldestRateMeta(products), [products])

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((prev) => !prev)
    else {
      setSortKey(key)
      setSortAsc(true)
    }
  }

  return (
    <div className="space-y-6">
      {/* Loan & profile controls */}
      <section className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
        {projectPrice && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-xs)] border border-[var(--primary-strong)]/25 bg-[var(--primary-light)] px-3 py-2 text-xs text-[var(--text-primary)]">
            <span>
              Prefilled from selected home price <strong className="font-mono">{formatINR(projectPrice)}</strong> (estimated loan <strong className="font-mono">{formatINR(loanAmount)}</strong>).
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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-primary)]">Loan amount (INR)</span>
            <input
              inputMode="numeric"
              value={formatIndianNumber(loanAmount)}
              placeholder="e.g. 50,00,000"
              onChange={(e) => setLoanAmount(Math.min(200_000_000, Number(e.target.value.replace(/\D/g, '')) || 0))}
              className="w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25"
            />
            <span className="block font-mono text-[11px] text-[var(--text-muted)]">{formatINR(loanAmount)}</span>
          </label>

          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-semibold text-[var(--text-primary)]">
              <span>Tenure</span>
              <span className="font-mono text-[var(--primary-strong)]">{finance.tenureYears} yrs</span>
            </span>
            <input
              type="range"
              min={5}
              max={30}
              step={1}
              value={finance.tenureYears}
              onChange={(e) => update({ tenureYears: Number(e.target.value) })}
              className="mt-2 w-full accent-[var(--primary-strong)]"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="flex justify-between font-semibold text-[var(--text-primary)]">
              <span>Holding period</span>
              <span className="font-mono text-[var(--primary-strong)]">{holdingYears} yrs</span>
            </span>
            <input
              type="range"
              min={3}
              max={15}
              step={1}
              value={holdingYears}
              onChange={(e) => setHoldingYears(Number(e.target.value))}
              className="mt-2 w-full accent-[var(--primary-strong)]"
            />
            <span className="block text-[11px] text-[var(--text-muted)]">
              Used to compare total interest + fees over {holdingYears} yrs
            </span>
          </label>
        </div>

        <div className="border-t border-[var(--border)] pt-3">
          {ready && !showProfileForm && (
            <p className="mb-2 text-xs text-[var(--text-secondary)]">
              Using your saved finance profile (<span className="font-mono font-semibold text-[var(--text-primary)]">{formatINR(finance.monthlyIncome + (finance.coApplicantIncome ?? 0))}/mo</span>, {finance.employment === 'self_employed' ? 'self-employed' : 'salaried'}, CIBIL: {finance.creditBand}).
            </p>
          )}
          <button
            type="button"
            onClick={() => setShowProfileForm((prev) => !prev)}
            aria-expanded={showProfileForm}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary-strong)] hover:underline"
          >
            {showProfileForm
              ? 'Hide personal finance profile'
              : ready
                ? 'Edit your income, employment & credit band'
                : 'Personalize by your income, employment & CIBIL band'}
            {showProfileForm ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          {showProfileForm && (
            <div className="mt-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-4">
              <FinanceProfileForm
                finance={finance}
                onChange={update}
                showAccountSync={!isChecking && !isGuest}
                saveToAccount={saveToAccount}
                onSaveToAccountChange={setSaveToAccount}
              />
            </div>
          )}
        </div>
      </section>

      {/* Bank comparison table */}
      <section aria-live="polite" className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
          <h2 className="text-sm font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
            Bank comparison
          </h2>
          {rateMeta.oldestDate && (
            <p className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <span>Indicative rates as of {rateMeta.oldestDate}</span>
              {rateMeta.isStale && (
                <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--warning)]/30 bg-[var(--warning-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--warning)]">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  Older than 45 days
                </span>
              )}
            </p>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-[var(--text-muted)]">
            <Loader2 className="h-6 w-6 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          </div>
        ) : failed ? (
          <p className="rounded-[var(--radius-sm)] border border-[var(--danger)]/30 bg-[var(--danger-light)] p-4 text-sm text-[var(--danger)]">
            Bank rates could not be loaded right now. Please try again shortly.
          </p>
        ) : sortedQuotes.length === 0 ? (
          <p className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border-strong)] bg-[var(--background)] p-5 text-sm text-[var(--text-secondary)]">
            No bank offers match your current inputs yet. Adjust your credit band, tenure, or check back after bank rates are published.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <thead className="border-b border-[var(--border)] text-xs font-semibold text-[var(--text-muted)]">
                <tr>
                  <th className="py-2.5 pr-4">Bank</th>
                  <th className="py-2.5 pr-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('ratePct')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-[var(--text-primary)]"
                    >
                      Rate
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="py-2.5 pr-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('emi')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-[var(--text-primary)]"
                    >
                      Monthly EMI
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="py-2.5 pr-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('processingFee')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-[var(--text-primary)]"
                    >
                      Fees (incl. GST)
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="py-2.5 pr-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('totalCostOverHolding')}
                      className="inline-flex items-center gap-1 font-semibold hover:text-[var(--text-primary)]"
                    >
                      Cost over {holdingYears} yrs
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="py-2.5 pr-4">Income fit</th>
                  <th className="py-2.5">Rate as of</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {sortedQuotes.map((q) => (
                  <tr key={q.productId} className="align-top">
                    <td className="py-3 pr-4 font-bold text-[var(--text-primary)]">{q.bankName}</td>
                    <td className="py-3 pr-4 font-mono font-semibold text-[var(--primary-strong)]">{q.ratePct}%</td>
                    <td className="py-3 pr-4 font-mono font-semibold text-[var(--text-primary)]">{formatINR(q.emi)}</td>
                    <td className="py-3 pr-4 font-mono text-[var(--text-secondary)]">{formatINR(q.processingFee)}</td>
                    <td className="py-3 pr-4 font-mono font-semibold text-[var(--text-primary)]">{formatINR(q.totalCostOverHolding)}</td>
                    <td className="py-3 pr-4">
                      {!ready ? (
                        <span className="text-xs text-[var(--text-muted)]">Add income</span>
                      ) : q.withinIncome ? (
                        <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--success)]/30 bg-[var(--success-light)] px-2 py-0.5 text-xs font-semibold text-[var(--success)]">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Within income
                        </span>
                      ) : (
                        <span className="inline-flex rounded-[var(--radius-xs)] border border-[var(--warning)]/30 bg-[var(--warning-light)] px-2 py-0.5 text-xs font-semibold text-[var(--warning)]">
                          Above income limit
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-xs text-[var(--text-muted)]">
                      <div className="font-mono">{q.rateAsOf}</div>
                      {q.sourceUrl && (
                        <a
                          href={q.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-0.5 inline-flex items-center gap-0.5 font-semibold text-[var(--primary-strong)] hover:underline"
                        >
                          Source
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {comparison.skipped.length > 0 && (
          <p className="text-xs text-[var(--text-muted)]">
            Not shown: {comparison.skipped.map((s) => `${s.bankName} (${s.reason.toLowerCase()})`).join('; ')}.
          </p>
        )}

        {rateMeta.isStale && (
          <p className="text-xs text-[var(--warning)]">
            Some listed bank rates are older than 45 days. Confirm current rates and processing fees directly with the bank.
          </p>
        )}
      </section>
    </div>
  )
}
