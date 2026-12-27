'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calculator,
  ChevronDown,
  ExternalLink,
  Landmark,
  RefreshCw,
  Scale,
  ShieldCheck,
  Wallet,
} from 'lucide-react'
import { calculateEMI, formatINR, formatIndianNumber } from '@/lib/finance-calculations'
import { rateAgeDays } from '@/lib/loan-product-schema'
import { classifyBankCategory, LOAN_RATE_STALE_DAYS, type BankCategory } from '@/lib/loans-helpers'
import type { LenderDirectoryItem } from './aggregator-types'

export interface LoanLandingFaq {
  question: string
  answer: string
}

export interface LoanAggregatorLandingProps {
  lenders: LenderDirectoryItem[]
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  initialLoanAmount?: number
  initialMonthlyIncome?: number
  tenureYears?: number
  /** Fallback indicative rate used only for the quick EMI preview when DB lenders have no rates yet. */
  previewRatePct?: number | null
  checkOffersHref?: string
  onCheckOffers?: (input: { loanAmount: number; monthlyIncome: number }) => void
  faqs?: LoanLandingFaq[]
}

const DEFAULT_FAQS: LoanLandingFaq[] = [
  {
    question: 'Does Propcinity charge borrowers any fee?',
    answer:
      'No. Checking offers, comparing APR, and submitting an application request through Propcinity is free for borrowers.',
  },
  {
    question: 'How are matching offers ranked?',
    answer:
      'Matching offers are sorted by lowest APR (which includes the processing fee) by default. Lenders cannot pay to rank higher.',
  },
  {
    question: 'Will checking offers affect my credit score?',
    answer:
      'No. Eligibility matching uses the credit score band and income you enter without triggering a bureau hard inquiry.',
  },
  {
    question: 'Why are some lenders listed separately as unmatched?',
    answer:
      'Every active lender in our database is evaluated against your inputs. If a lender does not match, we name it and show the reason such as minimum income, credit band, LTV, or tenure limit.',
  },
]

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Enter loan need and profile',
    detail: 'Share loan amount, property value, tenure, and monthly income. No Aadhaar or PAN number is collected.',
  },
  {
    step: '02',
    title: 'Review every lender by APR',
    detail: 'See matching offers sorted by lowest APR alongside processing fees, penal charges, KFS links, and unmatched lenders.',
  },
  {
    step: '03',
    title: 'Verify mobile OTP and track',
    detail: 'Confirm your phone with OTP and explicit consent to submit your request, then track status updates in one place.',
  },
] as const

const CATEGORY_LABEL: Record<BankCategory, string> = {
  psu: 'PSU Bank',
  private: 'Private Bank',
  hfc: 'HFC',
}

const AMOUNT_PRESETS = [
  { label: '30 L', value: 3_000_000 },
  { label: '50 L', value: 5_000_000 },
  { label: '75 L', value: 7_500_000 },
  { label: '1 Cr', value: 10_000_000 },
] as const

export default function LoanAggregatorLanding({
  lenders,
  loading = false,
  error = null,
  onRetry,
  initialLoanAmount = 5_000_000,
  initialMonthlyIncome = 150_000,
  tenureYears = 20,
  previewRatePct = null,
  checkOffersHref = '/loans/apply',
  onCheckOffers,
  faqs = DEFAULT_FAQS,
}: LoanAggregatorLandingProps) {
  const [loanAmount, setLoanAmount] = useState(initialLoanAmount)
  const [monthlyIncome, setMonthlyIncome] = useState(initialMonthlyIncome)
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0)

  const lowestDbRate = useMemo(() => {
    const rates = lenders
      .map((l) => l.minRatePct)
      .filter((r): r is number => typeof r === 'number' && Number.isFinite(r) && r > 0)
    if (rates.length === 0) return null
    return Math.min(...rates)
  }, [lenders])

  const effectivePreviewRate = lowestDbRate ?? previewRatePct
  const liveEmi = useMemo(() => {
    if (!(loanAmount > 0) || effectivePreviewRate == null || !(effectivePreviewRate > 0)) return null
    return calculateEMI(loanAmount, effectivePreviewRate, tenureYears * 12)
  }, [loanAmount, effectivePreviewRate, tenureYears])

  const emiSharePct = useMemo(() => {
    if (liveEmi == null || !(monthlyIncome > 0)) return null
    return Math.round((liveEmi / monthlyIncome) * 100)
  }, [liveEmi, monthlyIncome])

  const handleCheckOffersClick = () => {
    onCheckOffers?.({ loanAmount, monthlyIncome })
  }

  const checkOffersUrl = `${checkOffersHref}?amount=${encodeURIComponent(String(loanAmount))}&income=${encodeURIComponent(String(monthlyIncome))}`

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:px-6 sm:py-10">
      {/* Hero + Quick Live EMI Card */}
      <section
        aria-labelledby="loan-landing-heading"
        className="rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)] sm:p-8"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          <div className="space-y-3 lg:col-span-6">
            <p className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden="true" />
              No fee to borrower · Sorted by lowest APR · No paid ranking
            </p>
            <h1
              id="loan-landing-heading"
              className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl lg:text-4xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Compare home loan offers transparently by APR
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-[var(--text-secondary)]">
              See every matching lender from verified database rate sheets with its rate-as-of date, full APR including processing fees, and the exact reason whenever a lender does not match.
            </p>

            {/* Quick links to existing working calculators */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link
                href="/loans/emi-calculator"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
              >
                <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                EMI calculator
              </Link>
              <Link
                href="/loans/affordability"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
              >
                <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                Affordability calculator
              </Link>
              <Link
                href="/loans/compare"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
              >
                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                Compare table
              </Link>
            </div>
          </div>

          <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--background)] p-4 sm:p-5 lg:col-span-6">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="landing-loan-amount" className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)]">
                  <span>Loan amount (INR)</span>
                  <span className="font-mono text-[var(--primary-strong)]">
                    {loanAmount > 0 ? formatINR(loanAmount) : 'Enter amount'}
                  </span>
                </label>
                <input
                  id="landing-loan-amount"
                  type="text"
                  inputMode="numeric"
                  value={formatIndianNumber(loanAmount)}
                  placeholder="e.g. 50,00,000"
                  onChange={(e) =>
                    setLoanAmount(Math.min(200_000_000, Number(e.target.value.replace(/\D/g, '')) || 0))
                  }
                  className="min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 font-mono text-sm font-semibold text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20"
                />
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quick loan amounts">
                  {AMOUNT_PRESETS.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => setLoanAmount(preset.value)}
                      aria-pressed={loanAmount === preset.value}
                      className={`min-h-8 cursor-pointer rounded-[var(--radius-xs)] border px-2.5 py-1 font-mono text-xs font-semibold transition-colors ${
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

              <div className="space-y-1.5">
                <label htmlFor="landing-monthly-income" className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)]">
                  <span>Monthly net income (INR)</span>
                  <span className="font-mono text-[var(--text-secondary)]">
                    {monthlyIncome > 0 ? `${formatINR(monthlyIncome)}/mo` : 'Optional'}
                  </span>
                </label>
                <input
                  id="landing-monthly-income"
                  type="text"
                  inputMode="numeric"
                  value={formatIndianNumber(monthlyIncome)}
                  placeholder="e.g. 1,50,000"
                  onChange={(e) =>
                    setMonthlyIncome(Math.min(50_000_000, Number(e.target.value.replace(/\D/g, '')) || 0))
                  }
                  className="min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 font-mono text-sm font-semibold text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/20"
                />
              </div>

              {/* Live EMI summary */}
              <div
                aria-live="polite"
                className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3.5"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Indicative EMI ({tenureYears} yrs)
                  </p>
                  <p className="mt-0.5 font-mono text-xl font-bold text-[var(--text-primary)]">
                    {liveEmi != null ? `${formatINR(liveEmi)}/mo` : '--'}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {effectivePreviewRate != null
                      ? `At ${effectivePreviewRate}% p.a. (${lowestDbRate != null ? 'lowest published lender rate' : 'indicative input'})`
                      : 'Publish lender rates in admin to preview live EMI'}
                  </p>
                </div>
                {emiSharePct != null && (
                  <div className="text-right">
                    <p className="text-[11px] text-[var(--text-muted)]">EMI / income</p>
                    <p
                      className={`font-mono text-sm font-bold ${
                        emiSharePct <= 40
                          ? 'text-[var(--success)]'
                          : emiSharePct <= 50
                            ? 'text-[var(--warning)]'
                            : 'text-[var(--danger)]'
                      }`}
                    >
                      {emiSharePct}%
                    </p>
                  </div>
                )}
              </div>

              {onCheckOffers ? (
                <button
                  type="button"
                  onClick={handleCheckOffersClick}
                  className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--primary-hover)]"
                >
                  <span>Check offers</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <Link
                  href={checkOffersUrl}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--primary-hover)]"
                >
                  <span>Check offers</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Lender Directory (Database only) */}
      <section aria-labelledby="lender-list-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2
              id="lender-list-heading"
              className="text-lg font-bold text-[var(--text-primary)] sm:text-xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Lenders in our database
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Rates shown are read directly from verified rate sheets with each lender&apos;s rate-as-of date.
            </p>
          </div>
        </div>

        {loading ? (
          <div
            role="status"
            aria-label="Loading lenders"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
          >
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-28 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <div className="shimmer h-4 w-2/3 rounded" />
                <div className="shimmer mt-3 h-5 w-1/3 rounded" />
                <div className="shimmer mt-3 h-3 w-1/2 rounded" />
              </div>
            ))}
          </div>
        ) : error ? (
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
                className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--danger)]/40 bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--background)]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Try again
              </button>
            )}
          </div>
        ) : lenders.length === 0 ? (
          <div className="rounded-[var(--radius)] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center">
            <Landmark className="mx-auto h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
            <p className="mt-2 text-sm font-bold text-[var(--text-primary)]">
              No active lender rate sheets published yet
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              We only display verified lender rates from our database. Use the EMI or affordability calculators in the meantime.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {lenders.map((lender) => {
              const category = lender.category ?? classifyBankCategory(lender.bankName)
              const stale = rateAgeDays(lender.rateAsOf) > LOAN_RATE_STALE_DAYS
              return (
                <article
                  key={lender.id}
                  className="flex flex-col justify-between gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-[var(--text-primary)]">{lender.bankName}</h3>
                      <span className="mt-1 inline-block rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                        {CATEGORY_LABEL[category]}
                      </span>
                    </div>
                    {lender.minRatePct != null && (
                      <div className="shrink-0 text-right">
                        <p className="text-[11px] text-[var(--text-muted)]">From</p>
                        <p className="font-mono text-base font-bold text-[var(--primary-strong)]">
                          {lender.minRatePct.toFixed(2)}%
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5 text-xs text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1 font-mono">
                      Rate as of {lender.rateAsOf}
                      {stale && (
                        <AlertTriangle
                          className="h-3.5 w-3.5 text-[var(--warning)]"
                          aria-label="Rate older than 45 days"
                        />
                      )}
                    </span>
                    {lender.kfsUrl && /^https?:\/\//i.test(lender.kfsUrl) && (
                      <a
                        href={lender.kfsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[var(--primary-strong)] hover:underline"
                      >
                        KFS
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* How it works */}
      <section aria-labelledby="how-it-works-heading" className="space-y-4">
        <h2
          id="how-it-works-heading"
          className="text-lg font-bold text-[var(--text-primary)] sm:text-xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          How it works
        </h2>
        <ol className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {HOW_IT_WORKS_STEPS.map((item) => (
            <li
              key={item.step}
              className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--surface-dark)] font-mono text-xs font-bold text-white">
                {item.step}
              </span>
              <h3 className="mt-3 text-sm font-bold text-[var(--text-primary)]">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">{item.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* FAQ */}
      <section aria-labelledby="loan-faq-heading" className="space-y-3">
        <h2
          id="loan-faq-heading"
          className="text-lg font-bold text-[var(--text-primary)] sm:text-xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Frequently asked questions
        </h2>
        <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
          {faqs.map((faq, idx) => {
            const isOpen = openFaqIndex === idx
            const panelId = `loan-landing-faq-panel-${idx}`
            return (
              <div key={faq.question}>
                <button
                  type="button"
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-4 px-4 py-3.5 text-left text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--background)]"
                >
                  <span>{faq.question}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {isOpen && (
                  <div
                    id={panelId}
                    className="px-4 pb-4 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm"
                  >
                    {faq.answer}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
