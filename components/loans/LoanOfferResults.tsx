'use client'

import { useMemo, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ExternalLink,
  Info,
  Landmark,
  RefreshCw,
  Scale,
  ShieldCheck,
} from 'lucide-react'
import { formatINR } from '@/lib/finance-calculations'
import { rateAgeDays } from '@/lib/loan-product-schema'
import { classifyBankCategory, LOAN_RATE_STALE_DAYS, type BankCategory } from '@/lib/loans-helpers'
import type { MatchedLoanOffer, UnmatchedLender } from './aggregator-types'

export type OfferResultSortKey = 'aprPct' | 'ratePct' | 'emi' | 'processingFee'

export interface LoanOfferResultsProps {
  offers: MatchedLoanOffer[]
  unmatched: UnmatchedLender[]
  loading?: boolean
  error?: string | null
  hasSearched?: boolean
  selectedCompareIds?: string[]
  maxCompare?: number
  onToggleCompare?: (productId: string) => void
  onSelectOffer?: (offer: MatchedLoanOffer) => void
  onRetry?: () => void
  onAdjustInputs?: () => void
}

const SORT_OPTIONS: { key: OfferResultSortKey; label: string }[] = [
  { key: 'aprPct', label: 'Lowest APR (default)' },
  { key: 'ratePct', label: 'Lowest interest rate' },
  { key: 'emi', label: 'Lowest EMI' },
  { key: 'processingFee', label: 'Lowest processing fee' },
]

const CATEGORY_FILTERS: { id: 'all' | BankCategory; label: string }[] = [
  { id: 'all', label: 'All lenders' },
  { id: 'psu', label: 'PSU Banks' },
  { id: 'private', label: 'Private Banks' },
  { id: 'hfc', label: 'HFCs' },
]

const CATEGORY_LABEL: Record<BankCategory, string> = {
  psu: 'PSU Bank',
  private: 'Private Bank',
  hfc: 'HFC',
}

export default function LoanOfferResults({
  offers,
  unmatched,
  loading = false,
  error = null,
  hasSearched = true,
  selectedCompareIds = [],
  maxCompare = 3,
  onToggleCompare,
  onSelectOffer,
  onRetry,
  onAdjustInputs,
}: LoanOfferResultsProps) {
  const [sortKey, setSortKey] = useState<OfferResultSortKey>('aprPct')
  const [categoryFilter, setCategoryFilter] = useState<'all' | BankCategory>('all')
  const [onlyWithKfs, setOnlyWithKfs] = useState(false)

  const filteredOffers = useMemo(() => {
    const list = offers.filter((offer) => {
      const cat = offer.category ?? classifyBankCategory(offer.bankName)
      if (categoryFilter !== 'all' && cat !== categoryFilter) return false
      if (onlyWithKfs && !offer.kfsUrl) return false
      return true
    })
    list.sort((a, b) => a[sortKey] - b[sortKey] || a.aprPct - b.aprPct || a.processingFee - b.processingFee)
    return list
  }, [offers, categoryFilter, onlyWithKfs, sortKey])

  if (loading) {
    return (
      <div role="status" aria-label="Matching lenders" className="space-y-3">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
          >
            <div className="shimmer h-5 w-1/3 rounded" />
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="shimmer h-12 rounded" />
              <div className="shimmer h-12 rounded" />
              <div className="shimmer h-12 rounded" />
              <div className="shimmer h-12 rounded" />
            </div>
          </div>
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex flex-col items-start justify-between gap-3 rounded-[var(--radius)] border border-[var(--danger)]/30 bg-[var(--danger-light)] p-4 sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-2 text-sm text-[var(--danger)]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--danger)]/40 bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--background)]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Try again
          </button>
        )}
      </div>
    )
  }

  if (!hasSearched) {
    return (
      <div className="rounded-[var(--radius)] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center">
        <Landmark className="mx-auto h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
        <p className="mt-2 text-sm font-bold text-[var(--text-primary)]">Enter your details to view matching offers</p>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          We evaluate every active lender in our database and sort matches by lowest APR.
        </p>
      </div>
    )
  }

  const isEmptyDatabase = offers.length === 0 && unmatched.length === 0
  const isNoMatch = offers.length === 0 && unmatched.length > 0

  if (isEmptyDatabase) {
    return (
      <div className="rounded-[var(--radius)] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center">
        <Landmark className="mx-auto h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
        <p className="mt-2 text-sm font-bold text-[var(--text-primary)]">No active lenders available right now</p>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Verified lender rate sheets have not been published yet. Please check back shortly.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Ranking transparency banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-raised)] px-4 py-3 text-xs text-[var(--text-secondary)]">
        <p className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
          <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
          Sorted by lowest APR by default, with no paid ranking and no fee charged to borrowers.
        </p>
        <p className="font-mono text-[11px] text-[var(--text-muted)]">
          {offers.length} matched · {unmatched.length} unmatched
        </p>
      </div>

      {/* Controls (when there are matched offers) */}
      {offers.length > 0 && (
        <div className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by lender category">
              {CATEGORY_FILTERS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  aria-pressed={categoryFilter === cat.id}
                  className={`min-h-11 cursor-pointer rounded-[var(--radius-xs)] border px-3 py-2 text-xs font-semibold transition-colors ${
                    categoryFilter === cat.id
                      ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                      : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setOnlyWithKfs((prev) => !prev)}
              aria-pressed={onlyWithKfs}
              className={`min-h-11 cursor-pointer rounded-[var(--radius-xs)] border px-3 py-2 text-xs font-semibold transition-colors ${
                onlyWithKfs
                  ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                  : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
              }`}
            >
              Has KFS link
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3" role="group" aria-label="Sort matching offers">
            <span className="text-xs font-semibold text-[var(--text-muted)]">Sort:</span>
            {SORT_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSortKey(opt.key)}
                aria-pressed={sortKey === opt.key}
                className={`min-h-11 cursor-pointer rounded-[var(--radius-xs)] border px-3 py-2 text-xs font-semibold transition-colors ${
                  sortKey === opt.key
                    ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* No-match state */}
      {isNoMatch ? (
        <div className="rounded-[var(--radius)] border border-[var(--warning)]/40 bg-[var(--warning-light)] p-5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warning)]" aria-hidden="true" />
            <div className="space-y-1.5">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                No lenders matched your current inputs
              </h3>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                Review the lender-by-lender reasons below. Lowering the requested loan amount, extending tenure, or adding an earning co-applicant may unlock eligible offers.
              </p>
              {onAdjustInputs && (
                <button
                  type="button"
                  onClick={onAdjustInputs}
                  className="mt-2 inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-xs)] bg-[var(--surface-dark)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-strong)]"
                >
                  Adjust loan inputs
                </button>
              )}
            </div>
          </div>
        </div>
      ) : filteredOffers.length === 0 ? (
        <div className="rounded-[var(--radius)] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center">
          <p className="text-sm font-bold text-[var(--text-primary)]">No offers match the selected filters</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Clear your lender category or KFS filter to see all {offers.length} matching offers.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all')
              setOnlyWithKfs(false)
            }}
            className="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)]"
          >
            Reset filters
          </button>
        </div>
      ) : (
        /* Matched offers list */
        <div aria-live="polite" className="space-y-3">
          {filteredOffers.map((offer, idx) => {
            const category = offer.category ?? classifyBankCategory(offer.bankName)
            const isCompared = selectedCompareIds.includes(offer.productId)
            const compareAtLimit = !isCompared && selectedCompareIds.length >= maxCompare
            const isStale = rateAgeDays(offer.rateAsOf) > LOAN_RATE_STALE_DAYS
            const years = Math.round((offer.tenureMonths / 12) * 10) / 10

            return (
              <article
                key={offer.productId}
                className={`rounded-[var(--radius)] border bg-[var(--surface)] p-4 sm:p-5 ${
                  idx === 0 && sortKey === 'aprPct'
                    ? 'border-[var(--primary-strong)]/60'
                    : 'border-[var(--border)]'
                }`}
              >
                <div className="flex flex-col gap-4">
                  {/* Top row: Lender name + badges + actions */}
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)]">
                          {offer.bankLogoUrl && /^https?:\/\//i.test(offer.bankLogoUrl) ? (
                            <img src={offer.bankLogoUrl} alt="" className="h-full w-full object-contain p-1" />
                          ) : (
                            <Landmark className="h-4 w-4" aria-hidden="true" />
                          )}
                        </div>
                        <h3 className="text-base font-bold text-[var(--text-primary)]">{offer.bankName}</h3>
                        <span className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                          {CATEGORY_LABEL[category]}
                        </span>
                        {idx === 0 && sortKey === 'aprPct' && (
                          <span className="rounded-[var(--radius-xs)] bg-[var(--surface-dark)] px-2 py-0.5 text-[11px] font-semibold text-white">
                            Lowest APR
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1 font-mono">
                          Rate as of {offer.rateAsOf}
                          {isStale && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-[var(--warning-light)] px-1.5 py-0.5 font-sans text-[11px] font-semibold text-[var(--warning)]">
                              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              Older than 45 days
                            </span>
                          )}
                        </span>
                        {offer.kfsUrl && /^https?:\/\//i.test(offer.kfsUrl) ? (
                          <a
                            href={offer.kfsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[var(--primary-strong)] hover:underline"
                          >
                            Key Fact Statement (KFS)
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : (
                          <span>KFS link not published by lender</span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {onToggleCompare && (
                        <button
                          type="button"
                          disabled={compareAtLimit}
                          onClick={() => onToggleCompare(offer.productId)}
                          aria-pressed={isCompared}
                          title={compareAtLimit ? `Compare up to ${maxCompare} offers` : undefined}
                          className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border px-3.5 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                            isCompared
                              ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                              : 'border-[var(--border-strong)] bg-[var(--background)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {isCompared ? <Check className="h-4 w-4" aria-hidden="true" /> : <Scale className="h-4 w-4" aria-hidden="true" />}
                          <span>{isCompared ? 'Comparing' : 'Compare'}</span>
                        </button>
                      )}
                      {onSelectOffer && (
                        <button
                          type="button"
                          onClick={() => onSelectOffer(offer)}
                          className="inline-flex min-h-11 cursor-pointer items-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--primary-hover)]"
                        >
                          Apply with lender
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Key metrics hairline strip */}
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-[var(--border)] py-3.5 sm:grid-cols-4 lg:grid-cols-5">
                    <div>
                      <dt className="text-xs text-[var(--text-muted)]">APR (incl. fee)</dt>
                      <dd className="mt-0.5 font-mono text-lg font-bold text-[var(--primary-strong)]">
                        {offer.aprPct.toFixed(2)}%
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--text-muted)]">Interest rate</dt>
                      <dd className="mt-0.5 font-mono text-base font-bold text-[var(--text-primary)]">
                        {offer.ratePct.toFixed(2)}%
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--text-muted)]">Monthly EMI ({years}y)</dt>
                      <dd className="mt-0.5 font-mono text-base font-bold text-[var(--text-primary)]">
                        {formatINR(Math.round(offer.emi))}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[var(--text-muted)]">Processing fee</dt>
                      <dd className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">
                        {formatINR(offer.processingFee)}
                      </dd>
                    </div>
                    <div className="col-span-2 sm:col-span-4 lg:col-span-1">
                      <dt className="text-xs text-[var(--text-muted)]">Penal charges</dt>
                      <dd className="mt-0.5 text-xs font-medium text-[var(--text-secondary)]">
                        {offer.penalCharges || 'See lender KFS'}
                      </dd>
                    </div>
                  </dl>

                  {/* Why it matches */}
                  {offer.matchReasons.length > 0 && (
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5 text-xs">
                      <span className="font-semibold text-[var(--text-primary)]">Why it matches:</span>
                      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[var(--text-secondary)]">
                        {offer.matchReasons.map((reason) => (
                          <li key={reason} className="inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
                            <span>{reason}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Unmatched lenders list */}
      {unmatched.length > 0 && (
        <section
          aria-labelledby="unmatched-lenders-heading"
          className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
        >
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            <h3 id="unmatched-lenders-heading" className="text-sm font-bold text-[var(--text-primary)]">
              Lenders that did not match ({unmatched.length})
            </h3>
          </div>
          <ul className="divide-y divide-[var(--border)]">
            {unmatched.map((item) => (
              <li
                key={`${item.bankName}-${item.reason}`}
                className="flex flex-col gap-1 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="font-semibold text-[var(--text-primary)]">{item.bankName}</span>
                <span className="text-[var(--text-secondary)]">{item.reason}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
