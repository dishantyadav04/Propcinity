'use client'

import { AlertCircle, ExternalLink, Scale, X } from 'lucide-react'
import { formatINR } from '@/lib/finance-calculations'
import type { MatchedLoanOffer } from './aggregator-types'

export interface LoanOfferCompareProps {
  offers: MatchedLoanOffer[]
  loading?: boolean
  error?: string | null
  onRemove?: (productId: string) => void
  onClear?: () => void
  onSelectOffer?: (offer: MatchedLoanOffer) => void
}

export default function LoanOfferCompare({
  offers,
  loading = false,
  error = null,
  onRemove,
  onClear,
  onSelectOffer,
}: LoanOfferCompareProps) {
  const compared = offers.slice(0, 3)

  if (loading) {
    return (
      <div
        role="status"
        aria-label="Loading comparison"
        className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5"
      >
        <div className="shimmer h-5 w-1/3 rounded" />
        <div className="shimmer h-36 w-full rounded" />
      </div>
    )
  }

  if (error) {
    return (
      <div
        role="alert"
        className="flex items-start gap-2 rounded-[var(--radius)] border border-[var(--danger)]/30 bg-[var(--danger-light)] p-4 text-sm text-[var(--danger)]"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{error}</span>
      </div>
    )
  }

  if (compared.length < 2) {
    return (
      <div className="rounded-[var(--radius)] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center">
        <Scale className="mx-auto h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
        <p className="mt-2 text-sm font-bold text-[var(--text-primary)]">
          Select 2 or 3 offers to compare side by side
        </p>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Compare APR, interest rate, EMI, processing fee, penal charges, and Key Fact Statements in one view.
        </p>
      </div>
    )
  }

  const lowestApr = Math.min(...compared.map((o) => o.aprPct))

  return (
    <section
      aria-labelledby="loan-compare-heading"
      className="space-y-4 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div className="flex items-center gap-2">
          <Scale className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
          <h2
            id="loan-compare-heading"
            className="text-base font-bold text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Side-by-side comparison ({compared.length} of 3)
          </h2>
        </div>
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Clear all
          </button>
        )}
      </div>

      <p className="text-[11px] text-[var(--text-muted)] sm:hidden">
        Swipe horizontally to compare all columns.
      </p>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] border-collapse text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-[var(--border)]">
              <th scope="col" className="w-36 py-2.5 pr-3 font-semibold text-[var(--text-muted)]">
                Term
              </th>
              {compared.map((offer) => (
                <th key={offer.productId} scope="col" className="min-w-[10rem] px-3 py-2.5 align-top">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-[var(--text-primary)]">{offer.bankName}</span>
                    {onRemove && (
                      <button
                        type="button"
                        onClick={() => onRemove(offer.productId)}
                        aria-label={`Remove ${offer.bankName} from comparison`}
                        className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:bg-[var(--background)] hover:text-[var(--text-primary)]"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            <tr>
              <th scope="row" className="py-2.5 pr-3 font-medium text-[var(--text-secondary)]">
                APR (incl. fee)
              </th>
              {compared.map((offer) => (
                <td key={offer.productId} className="px-3 py-2.5 font-mono font-bold text-[var(--primary-strong)]">
                  <span>{offer.aprPct.toFixed(2)}%</span>
                  {offer.aprPct === lowestApr && (
                    <span className="ml-1.5 inline-block rounded bg-[var(--success-light)] px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[var(--success)]">
                      Lowest
                    </span>
                  )}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="py-2.5 pr-3 font-medium text-[var(--text-secondary)]">
                Interest rate
              </th>
              {compared.map((offer) => (
                <td key={offer.productId} className="px-3 py-2.5 font-mono font-semibold text-[var(--text-primary)]">
                  {offer.ratePct.toFixed(2)}% p.a.
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="py-2.5 pr-3 font-medium text-[var(--text-secondary)]">
                Monthly EMI
              </th>
              {compared.map((offer) => (
                <td key={offer.productId} className="px-3 py-2.5 font-mono font-semibold text-[var(--text-primary)]">
                  {formatINR(Math.round(offer.emi))}/mo
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="py-2.5 pr-3 font-medium text-[var(--text-secondary)]">
                Tenure
              </th>
              {compared.map((offer) => (
                <td key={offer.productId} className="px-3 py-2.5 font-mono text-[var(--text-secondary)]">
                  {Math.round((offer.tenureMonths / 12) * 10) / 10} yrs ({offer.tenureMonths} mo)
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="py-2.5 pr-3 font-medium text-[var(--text-secondary)]">
                Processing fee (incl. GST)
              </th>
              {compared.map((offer) => (
                <td key={offer.productId} className="px-3 py-2.5 font-mono text-[var(--text-primary)]">
                  {formatINR(offer.processingFee)}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="py-2.5 pr-3 font-medium text-[var(--text-secondary)]">
                Penal charges
              </th>
              {compared.map((offer) => (
                <td key={offer.productId} className="px-3 py-2.5 text-xs text-[var(--text-secondary)]">
                  {offer.penalCharges || 'See lender KFS'}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="py-2.5 pr-3 font-medium text-[var(--text-secondary)]">
                Key Fact Statement
              </th>
              {compared.map((offer) => (
                <td key={offer.productId} className="px-3 py-2.5 text-xs">
                  {offer.kfsUrl && /^https?:\/\//i.test(offer.kfsUrl) ? (
                    <a
                      href={offer.kfsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[var(--primary-strong)] hover:underline"
                    >
                      View KFS
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="text-[var(--text-muted)]">Not published</span>
                  )}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="py-2.5 pr-3 font-medium text-[var(--text-secondary)]">
                Rate as of
              </th>
              {compared.map((offer) => (
                <td key={offer.productId} className="px-3 py-2.5 font-mono text-xs text-[var(--text-muted)]">
                  {offer.rateAsOf}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className="py-2.5 pr-3 font-medium text-[var(--text-secondary)]">
                Why it matches
              </th>
              {compared.map((offer) => (
                <td key={offer.productId} className="px-3 py-2.5 align-top text-xs text-[var(--text-secondary)]">
                  {offer.matchReasons.length > 0 ? offer.matchReasons.join('; ') : 'Meets published eligibility criteria'}
                </td>
              ))}
            </tr>
            {onSelectOffer && (
              <tr>
                <th scope="row" className="py-3 pr-3 font-medium text-[var(--text-secondary)]">
                  Action
                </th>
                {compared.map((offer) => (
                  <td key={offer.productId} className="px-3 py-3">
                    <button
                      type="button"
                      onClick={() => onSelectOffer(offer)}
                      className="min-h-11 cursor-pointer rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)]"
                    >
                      Apply
                    </button>
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
