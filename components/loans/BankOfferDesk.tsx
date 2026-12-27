'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Landmark,
  Loader2,
  Scale,
  ShieldCheck,
  X,
} from 'lucide-react'
import type { ProductQuote, SkippedBank } from '@/lib/finance-engine'
import { classifyBankCategory, type BankCategory } from '@/lib/loans-helpers'
import { formatINR } from '@/lib/finance-calculations'

export type OfferSortKey = 'totalCostOverHolding' | 'ratePct' | 'emi' | 'processingFee'

interface BankOfferDeskProps {
  loanAmount: number
  tenureYears: number
  holdingYears: number
  quotes: ProductQuote[]
  skipped: SkippedBank[]
  loading: boolean
  failed: boolean
  ready: boolean
  womanCoApplicant: boolean
  onToggleWomanCoApplicant: () => void
  rateMeta: { oldestDate: string | null; isStale: boolean }
  selectedBankId: string | null
  onSelectBank: (quote: ProductQuote) => void
  onRequestAdvisorForBank: (quote: ProductQuote) => void
}

const CATEGORY_FILTERS: { id: 'all' | BankCategory; label: string }[] = [
  { id: 'all', label: 'All Lenders' },
  { id: 'psu', label: 'PSU Banks' },
  { id: 'private', label: 'Private Banks' },
  { id: 'hfc', label: 'HFCs' },
]

const SORT_OPTIONS: { key: OfferSortKey; label: string }[] = [
  { key: 'totalCostOverHolding', label: 'Lowest 7-yr cost' },
  { key: 'ratePct', label: 'Lowest rate' },
  { key: 'emi', label: 'Lowest EMI' },
  { key: 'processingFee', label: 'Lowest fees' },
]

const CATEGORY_BADGE: Record<BankCategory, string> = {
  psu: 'PSU Bank',
  private: 'Private Bank',
  hfc: 'HFC',
}

export default function BankOfferDesk({
  loanAmount,
  tenureYears,
  holdingYears,
  quotes,
  skipped,
  loading,
  failed,
  ready,
  womanCoApplicant,
  onToggleWomanCoApplicant,
  rateMeta,
  selectedBankId,
  onSelectBank,
  onRequestAdvisorForBank,
}: BankOfferDeskProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | BankCategory>('all')
  const [onlyEligible, setOnlyEligible] = useState(false)
  const [sortKey, setSortKey] = useState<OfferSortKey>('totalCostOverHolding')
  const [compareIds, setCompareIds] = useState<string[]>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)

  const filteredQuotes = useMemo(() => {
    const list = quotes.filter((q) => {
      if (categoryFilter !== 'all' && classifyBankCategory(q.bankName) !== categoryFilter) {
        return false
      }
      if (onlyEligible && ready && !q.withinIncome) {
        return false
      }
      return true
    })
    list.sort((a, b) => a[sortKey] - b[sortKey])
    return list
  }, [quotes, categoryFilter, onlyEligible, ready, sortKey])

  const highestCost = useMemo(
    () => (filteredQuotes.length > 1 ? Math.max(...filteredQuotes.map((q) => q.totalCostOverHolding)) : 0),
    [filteredQuotes],
  )

  const visibleQuotes = showAll ? filteredQuotes : filteredQuotes.slice(0, 6)

  const comparedQuotes = useMemo(
    () => quotes.filter((q) => compareIds.includes(q.productId)),
    [quotes, compareIds],
  )

  const toggleCompare = (productId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) return prev.filter((id) => id !== productId)
      if (prev.length >= 3) return [...prev.slice(1), productId]
      return [...prev, productId]
    })
  }

  return (
    <div className="space-y-4">
      {/* Filter & Sort Controls */}
      <div className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter lender type">
            {CATEGORY_FILTERS.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                aria-pressed={categoryFilter === cat.id}
                className={`min-h-8 cursor-pointer rounded-[var(--radius-xs)] border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  categoryFilter === cat.id
                    ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                    : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleWomanCoApplicant}
              aria-pressed={womanCoApplicant}
              className={`min-h-8 cursor-pointer rounded-[var(--radius-xs)] border px-2.5 py-1 text-xs font-semibold transition-colors ${
                womanCoApplicant
                  ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                  : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              Woman co-applicant (-0.05%)
            </button>
            {ready && (
              <button
                type="button"
                onClick={() => setOnlyEligible((v) => !v)}
                aria-pressed={onlyEligible}
                className={`min-h-8 cursor-pointer rounded-[var(--radius-xs)] border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  onlyEligible
                    ? 'border-[var(--success)] bg-[var(--success-light)] text-[var(--success)]'
                    : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                Within eligibility only
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sort bank offers">
            <span className="text-xs font-semibold text-[var(--text-muted)]">Sort:</span>
            {SORT_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSortKey(opt.key)}
                aria-pressed={sortKey === opt.key}
                className={`min-h-7 cursor-pointer rounded-[var(--radius-xs)] border px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                  sortKey === opt.key
                    ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
            {rateMeta.oldestDate && (
              <span className="inline-flex items-center gap-1">
                Rates as of {rateMeta.oldestDate}
                {rateMeta.isStale && <AlertTriangle className="h-3.5 w-3.5 text-[var(--warning)]" aria-hidden="true" />}
              </span>
            )}
            <Link href="/loans/compare" className="font-semibold text-[var(--primary-strong)] hover:underline">
              Full table
            </Link>
          </div>
        </div>
      </div>

      {/* Side-by-Side 2-3 Bank Comparison Tray */}
      {comparedQuotes.length >= 2 && (
        <div className="rounded-[var(--radius)] border-2 border-[var(--primary-strong)]/40 bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Side-by-Side Bank Comparison ({comparedQuotes.length} selected)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-[var(--radius-xs)] px-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-[var(--text-muted)]">
                  <th className="py-2 pr-3 font-semibold">Metric</th>
                  {comparedQuotes.map((q) => (
                    <th key={q.productId} className="px-3 py-2 font-bold text-[var(--text-primary)]">
                      {q.bankName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                <tr>
                  <td className="py-2 pr-3 text-[var(--text-secondary)]">Category</td>
                  {comparedQuotes.map((q) => (
                    <td key={q.productId} className="px-3 py-2 font-semibold">
                      {CATEGORY_BADGE[classifyBankCategory(q.bankName)]}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-[var(--text-secondary)]">Indicative Rate</td>
                  {comparedQuotes.map((q) => (
                    <td key={q.productId} className="px-3 py-2 font-mono font-bold text-[var(--primary-strong)]">
                      {q.ratePct}% p.a.
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-[var(--text-secondary)]">Est. Monthly EMI</td>
                  {comparedQuotes.map((q) => (
                    <td key={q.productId} className="px-3 py-2 font-mono font-semibold text-[var(--text-primary)]">
                      {formatINR(q.emi)}/mo
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-[var(--text-secondary)]">Processing Fee (incl. GST)</td>
                  {comparedQuotes.map((q) => (
                    <td key={q.productId} className="px-3 py-2 font-mono text-[var(--text-primary)]">
                      {formatINR(q.processingFee)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-[var(--text-secondary)]">{holdingYears}-Yr Total Outflow Cost</td>
                  {comparedQuotes.map((q) => (
                    <td key={q.productId} className="px-3 py-2 font-mono font-bold text-[var(--text-primary)]">
                      {formatINR(q.totalCostOverHolding)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-[var(--text-secondary)]">Prepayment Penalty (Floating)</td>
                  {comparedQuotes.map((q) => (
                    <td key={q.productId} className="px-3 py-2 font-semibold text-[var(--success)]">
                      Zero (RBI rule)
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-[var(--text-secondary)]">Action</td>
                  {comparedQuotes.map((q) => (
                    <td key={q.productId} className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => onRequestAdvisorForBank(q)}
                        className="min-h-8 cursor-pointer rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-3 py-1 font-semibold text-white hover:bg-[var(--primary-hover)]"
                      >
                        Lock offer
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Bank Offer Cards */}
      <div aria-live="polite" className="space-y-3">
        {loading ? (
          <div className="flex items-center justify-center rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] py-12 text-[var(--text-muted)]">
            <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          </div>
        ) : failed ? (
          <div className="rounded-[var(--radius)] border border-[var(--danger)]/30 bg-[var(--danger-light)] p-4 text-sm text-[var(--danger)]">
            Bank rates could not be loaded right now. Refresh shortly, or use the EMI &amp; Prepayment tab with your own rate.
          </div>
        ) : visibleQuotes.length === 0 ? (
          <div className="rounded-[var(--radius)] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center">
            <Landmark className="mx-auto h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
            <p className="mt-2 text-sm font-bold text-[var(--text-primary)]">
              No bank offers match these filters
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Try switching to All Lenders or turning off the eligibility-only filter.
            </p>
          </div>
        ) : (
          visibleQuotes.map((q, index) => {
            const cat = classifyBankCategory(q.bankName)
            const isTop = index === 0
            const isSelected = selectedBankId === q.productId
            const isCompared = compareIds.includes(q.productId)
            const isExpanded = expandedId === q.productId
            const savingsVsHighest = highestCost > q.totalCostOverHolding ? highestCost - q.totalCostOverHolding : 0
            const modtEst = Math.min(35_000, Math.max(5_000, Math.round(loanAmount * 0.003)))

            return (
              <article
                key={q.productId}
                className={`rounded-[var(--radius)] border bg-[var(--surface)] p-4 transition-colors ${
                  isSelected
                    ? 'border-[var(--primary-strong)] shadow-[var(--shadow-sm)]'
                    : isTop
                      ? 'border-[var(--primary-strong)]/50'
                      : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex flex-col gap-3">
                  {/* Top Row: Bank + Badges + Compare toggle */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)]">
                        {q.bankLogoUrl && /^https?:\/\//i.test(q.bankLogoUrl) ? (
                          <img src={q.bankLogoUrl} alt="" className="h-full w-full object-contain p-1" />
                        ) : (
                          <Landmark className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-bold text-[var(--text-primary)] sm:text-base">{q.bankName}</h3>
                          <span className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                            {CATEGORY_BADGE[cat]}
                          </span>
                          {isTop && (
                            <span className="rounded-[var(--radius-xs)] bg-[var(--surface-dark)] px-2 py-0.5 text-[11px] font-semibold text-white">
                              Best ranked
                            </span>
                          )}
                          {ready && (
                            <span
                              className={`rounded-[var(--radius-xs)] border px-2 py-0.5 text-[11px] font-semibold ${
                                q.withinIncome
                                  ? 'border-[var(--success)]/30 bg-[var(--success-light)] text-[var(--success)]'
                                  : 'border-[var(--warning)]/30 bg-[var(--warning-light)] text-[var(--warning)]'
                              }`}
                            >
                              {q.withinIncome ? 'High Fit' : 'Needs Co-applicant / Lower Loan'}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                          <span>As of {q.rateAsOf}</span>
                          {savingsVsHighest >= 25_000 && (
                            <span className="font-semibold text-[var(--success)]">
                              Saves {formatINR(savingsVsHighest)} over {holdingYears} yrs vs costliest quote
                            </span>
                          )}
                          {q.sourceUrl && (
                            <a
                              href={q.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 font-semibold text-[var(--primary-strong)] hover:underline"
                            >
                              Source
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleCompare(q.productId)}
                      aria-pressed={isCompared}
                      className={`inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-[var(--radius-xs)] border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        isCompared
                          ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                          : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      {isCompared ? <Check className="h-3.5 w-3.5" /> : <Scale className="h-3.5 w-3.5" />}
                      <span>{isCompared ? 'Comparing' : 'Compare'}</span>
                    </button>
                  </div>

                  {/* Metrics Grid */}
                  <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                      <dt className="text-[11px] text-[var(--text-muted)]">Interest rate</dt>
                      <dd className="mt-0.5 font-mono text-base font-bold text-[var(--primary-strong)]">
                        {q.ratePct}% <span className="font-sans text-xs font-normal text-[var(--text-muted)]">p.a.</span>
                      </dd>
                    </div>
                    <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                      <dt className="text-[11px] text-[var(--text-muted)]">Est. EMI ({tenureYears}y)</dt>
                      <dd className="mt-0.5 font-mono text-base font-bold text-[var(--text-primary)]">
                        {formatINR(q.emi)}
                      </dd>
                    </div>
                    <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                      <dt className="text-[11px] text-[var(--text-muted)]">Processing fee</dt>
                      <dd className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">
                        {formatINR(q.processingFee)}
                      </dd>
                    </div>
                    <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                      <dt className="text-[11px] text-[var(--text-muted)]">{holdingYears}-yr total cost</dt>
                      <dd className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">
                        {formatINR(q.totalCostOverHolding)}
                      </dd>
                    </div>
                  </dl>

                  {/* Action Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : q.productId)}
                      aria-expanded={isExpanded}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <span>Fee &amp; sanction breakdown</span>
                      {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectBank(q)}
                        className={`min-h-9 cursor-pointer rounded-[var(--radius-xs)] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isSelected
                            ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                            : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--text-primary)]'
                        }`}
                      >
                        {isSelected ? 'Selected in plan' : 'Select bank'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestAdvisorForBank(q)}
                        className="min-h-9 cursor-pointer rounded-[var(--radius-xs)] bg-[var(--surface-dark)] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--primary-strong)]"
                      >
                        Get sanction help
                      </button>
                    </div>
                  </div>

                  {/* Expandable Consultant Breakdown */}
                  {isExpanded && (
                    <div className="grid grid-cols-1 gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3.5 text-xs sm:grid-cols-3">
                      <div className="space-y-1">
                        <p className="font-bold text-[var(--text-primary)]">Upfront Fee Breakdown</p>
                        <p className="text-[var(--text-secondary)]">
                          Processing (incl. 18% GST): <span className="font-mono font-semibold">{formatINR(q.processingFee)}</span>
                        </p>
                        <p className="text-[var(--text-secondary)]">
                          Est. MODT + Legal/Tech: <span className="font-mono font-semibold">{formatINR(modtEst)}</span>
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="font-bold text-[var(--text-primary)]">Rate &amp; Prepayment Policy</p>
                        <p className="text-[var(--text-secondary)]">Benchmark: Repo-linked floating (EBLR)</p>
                        <p className="inline-flex items-center gap-1 font-semibold text-[var(--success)]">
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          Zero prepayment penalty (RBI norm)
                        </p>
                      </div>
                      <div className="space-y-1">
                        <p className="font-bold text-[var(--text-primary)]">{holdingYears}-Year Interest Outflow</p>
                        <p className="text-[var(--text-secondary)]">
                          Interest paid in {holdingYears} yrs:{' '}
                          <span className="font-mono font-semibold">{formatINR(q.interestOverHolding)}</span>
                        </p>
                        <p className="text-[var(--text-muted)]">
                          Final rate depends on bureau report, employer category &amp; MahaRERA legal check.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            )
          })
        )}
      </div>

      {filteredQuotes.length > 6 && (
        <div className="text-center">
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="min-h-9 cursor-pointer rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-strong)]"
          >
            {showAll ? 'Show top 6 offers' : `Show all ${filteredQuotes.length} bank offers`}
          </button>
        </div>
      )}

      {skipped.length > 0 && (
        <p className="text-xs text-[var(--text-muted)]">
          Not shown: {skipped.map((s) => `${s.bankName} (${s.reason.toLowerCase()})`).join('; ')}.
        </p>
      )}
    </div>
  )
}
