'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  BadgePercent,
  BookOpen,
  Briefcase,
  Building2,
  Calculator,
  CheckCircle2,
  ChevronDown,
  Compass,
  ExternalLink,
  FileText,
  Landmark,
  Loader2,
  PhoneCall,
  Scale,
  ShieldCheck,
  UserCheck,
  Wallet,
} from 'lucide-react'
import {
  FINANCE_DEFAULTS,
  emiExact,
  incomeBasedLoan,
  maxAffordablePrice,
  maxTenureMonths,
  quoteProducts,
  type BankProduct,
  type CreditBand,
  type EmploymentType,
  type FinanceProfile,
  type ProductQuote,
} from '@/lib/finance-engine'
import { COST_DEFAULTS, ltvForPrice } from '@/lib/cost-of-ownership'
import { calculateEMI, formatINR, formatIndianNumber } from '@/lib/finance-calculations'
import { exploreBudgetHref, oldestRateMeta } from '@/lib/loans-helpers'
import { useFinanceProfile } from '@/hooks/useFinanceProfile'
import CallbackRequestSheet from '@/components/conversion/CallbackRequestSheet'
import LoanAdvisorCta from '@/components/loans/LoanAdvisorCta'
import type { Blog } from '@/types/blog'

type OfferSortKey = 'totalCostOverHolding' | 'ratePct' | 'emi' | 'processingFee'
type QuickCalcTab = 'emi' | 'affordability'
type EligibilityTab = 'salaried' | 'self_employed'

const LOAN_PRESETS = [
  { label: '30 L', value: 3_000_000 },
  { label: '50 L', value: 5_000_000 },
  { label: '75 L', value: 7_500_000 },
  { label: '1 Cr', value: 10_000_000 },
] as const

const CREDIT_PILLS: { value: CreditBand; label: string }[] = [
  { value: 'excellent', label: '750+' },
  { value: 'good', label: '700-749' },
  { value: 'fair', label: '650-699' },
  { value: 'unknown', label: 'Not sure' },
]

const SORT_OPTIONS: { key: OfferSortKey; label: string }[] = [
  { key: 'totalCostOverHolding', label: 'Lowest 7-yr cost' },
  { key: 'ratePct', label: 'Lowest rate' },
  { key: 'emi', label: 'Lowest EMI' },
  { key: 'processingFee', label: 'Lowest fees' },
]

const DOCUMENTS: Record<EligibilityTab, { group: string; items: string[] }[]> = {
  salaried: [
    {
      group: 'Identity & Address (KYC)',
      items: ['PAN card and Aadhaar / Passport / Voter ID', 'Passport-size photographs', 'Current residence address proof'],
    },
    {
      group: 'Income & Banking',
      items: ['Last 3 months salary slips', 'Latest Form 16 and last 2 years ITR', 'Last 6 months salary account bank statements'],
    },
    {
      group: 'Property & RERA',
      items: ['Allotment letter / Agreement to Sale', 'MahaRERA registration number & expiry details', 'Commencement Certificate (under-construction) or Occupancy Certificate (ready)'],
    },
  ],
  self_employed: [
    {
      group: 'Identity & Business Proof',
      items: ['PAN card and Aadhaar / Passport', 'Business registration, GST certificate, or shop act license', 'Office address proof and 3+ years business continuity proof'],
    },
    {
      group: 'Financials & Banking',
      items: ['Last 3 years ITR with computation of income', 'CA-certified Balance Sheet and Profit & Loss statements', 'Last 12 months personal and business bank statements'],
    },
    {
      group: 'Property & RERA',
      items: ['Allotment letter / Agreement to Sale', 'MahaRERA registration details and payment schedule', 'Approved building plan, CC / OC, and builder NOC'],
    },
  ],
}

const FAQS: { q: string; a: string }[] = [
  {
    q: 'How do banks decide the maximum home loan I can get?',
    a: 'Banks take the lower of two limits: the RBI Loan-to-Value (LTV) cap on the property price (90% up to Rs 30L, 80% up to Rs 75L, 75% above Rs 75L) and the loan amount your monthly income supports after deducting existing EMIs (FOIR limit) over the tenure remaining before maturity age.',
  },
  {
    q: 'Does checking my eligibility here affect my CIBIL score?',
    a: 'No. Every calculation runs locally in your browser without pulling your credit bureau report. Your income, savings, and existing EMIs stay on your device unless you explicitly opt in to share a rounded summary with a Propcinity advisor.',
  },
  {
    q: 'Why does RERA status matter for my home loan?',
    a: 'Banks check MahaRERA registration, expiry dates, commencement or occupancy certificates, and litigation before sanctioning a home loan. An unregistered or expired RERA project is commonly declined by banks even if your personal income qualifies.',
  },
  {
    q: 'What is the difference between Pre-EMI and Full EMI?',
    a: 'For under-construction homes, banks disburse your loan in stages as construction progresses. During construction you typically pay interest only on the disbursed portion (Pre-EMI), while continuing to pay rent if you live in a rented home. Full EMI starts once the full loan is disbursed or upon possession.',
  },
  {
    q: 'How can I increase my home loan eligibility?',
    a: 'Adding an earning co-applicant (such as a spouse or parent), closing smaller high-EMI personal or consumer loans first, maintaining a 750+ CIBIL score, or choosing a longer tenure within your age limit can meaningfully increase your eligible loan.',
  },
  {
    q: 'Are the interest rates shown guaranteed by the bank?',
    a: 'No. Rates shown are indicative rates updated by our team with a visible "as of" date and source link. Final interest rates, processing fees, and sanction amounts are decided solely by the lender after verifying your credit report, income documents, and property legal check.',
  },
]

export default function LoansHubClient({ guides }: { guides: Blog[] }) {
  const { finance, update, ready } = useFinanceProfile()

  const [loanAmount, setLoanAmount] = useState(5_000_000)
  const [holdingYears] = useState(FINANCE_DEFAULTS.holdingYears)
  const [sortKey, setSortKey] = useState<OfferSortKey>('totalCostOverHolding')
  const [showAllOffers, setShowAllOffers] = useState(false)
  const [calcTab, setCalcTab] = useState<QuickCalcTab>('emi')
  const [readyToMove, setReadyToMove] = useState(false)
  const [eligibilityTab, setEligibilityTab] = useState<EligibilityTab>('salaried')
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  const [products, setProducts] = useState<BankProduct[]>([])
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [productsFailed, setProductsFailed] = useState(false)

  const [callbackOpen, setCallbackOpen] = useState(false)
  const [callbackSource, setCallbackSource] = useState('loans_hub')

  useEffect(() => {
    let alive = true
    fetch('/api/loan-products')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('bad status'))))
      .then((d: { products?: BankProduct[] }) => {
        if (alive) setProducts(d.products ?? [])
      })
      .catch(() => {
        if (alive) setProductsFailed(true)
      })
      .finally(() => {
        if (alive) setLoadingProducts(false)
      })
    return () => {
      alive = false
    }
  }, [])

  // Fall back to age 30 for first-time visitors browsing rates before typing their age.
  const effectiveProfile: FinanceProfile = useMemo(
    () => ({
      ...finance,
      age: finance.age >= FINANCE_DEFAULTS.minAge ? finance.age : 30,
    }),
    [finance],
  )

  const comparison = useMemo(
    () => quoteProducts(loanAmount, finance.tenureYears, effectiveProfile, products, FINANCE_DEFAULTS, holdingYears),
    [loanAmount, finance.tenureYears, effectiveProfile, products, holdingYears],
  )

  const sortedQuotes = useMemo(() => {
    const list = [...comparison.quotes]
    list.sort((a: ProductQuote, b: ProductQuote) => a[sortKey] - b[sortKey])
    return list
  }, [comparison.quotes, sortKey])

  const visibleQuotes = showAllOffers ? sortedQuotes : sortedQuotes.slice(0, 5)
  const rateMeta = useMemo(() => oldestRateMeta(products), [products])
  const lowestRate = useMemo(
    () => (comparison.quotes.length > 0 ? Math.min(...comparison.quotes.map((q) => q.ratePct)) : null),
    [comparison.quotes],
  )

  // Quick EMI calculation for the hero card and tabbed calculator workbench
  const emiSummary = useMemo(() => {
    const months = Math.round(finance.tenureYears * 12)
    const rate = lowestRate ?? finance.ratePct
    const exact = emiExact(loanAmount, rate, months)
    const emi = Math.round(exact)
    const totalPayable = Math.round(exact * months)
    const totalInterest = Math.max(0, totalPayable - loanAmount)
    const principalShare = totalPayable > 0 ? Math.round((loanAmount / totalPayable) * 100) : 50
    return { emi, totalPayable, totalInterest, principalShare, rate }
  }, [loanAmount, finance.tenureYears, finance.ratePct, lowestRate])

  // Eligibility / Affordability calculation
  const eligibility = useMemo(() => {
    const months = Math.min(Math.round(finance.tenureYears * 12), maxTenureMonths(effectiveProfile))
    if (!ready || months <= 0) return null
    const incomeLoan = incomeBasedLoan(finance, finance.ratePct, months)
    const maxPrice = maxAffordablePrice(finance, {
      ratePct: finance.ratePct,
      tenureYears: finance.tenureYears,
      readyToMove,
    })
    const ltvLoan = maxPrice > 0 ? Math.round(maxPrice * ltvForPrice(maxPrice)) : 0
    const bestLoan = maxPrice > 0 ? Math.min(incomeLoan, ltvLoan) : incomeLoan
    const emi = calculateEMI(bestLoan, finance.ratePct, months)
    return { incomeLoan, maxPrice, bestLoan, emi, tenureYears: Math.round(months / 12) }
  }, [finance, effectiveProfile, ready, readyToMove])

  const openCallback = (source: string) => {
    setCallbackSource(source)
    setCallbackOpen(true)
  }

  return (
    <div className="space-y-12 pb-12">
      {/* ── 1. Architectural Split Hero ───────────────────────────── */}
      <section className="architectural-grid border-b border-[var(--border)] bg-[var(--background)]">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:py-14">
          {/* Hero left: headline, value props, live stats */}
          <div className="space-y-6 lg:col-span-7">
            <div className="space-y-3">
              <h1
                className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.08]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Plan your home loan &amp; compare the best bank offers
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                Compare indicative home loan rates, processing fees, and 7-year total cost across banks in seconds. No phone number required to calculate, and zero impact on your CIBIL score.
              </p>
            </div>

            <ul className="grid grid-cols-1 gap-2.5 text-sm text-[var(--text-primary)] sm:grid-cols-2">
              {[
                'Compare total 7-year cost, not just headline rate',
                'Instant RBI LTV, FOIR & age-cap eligibility check',
                'RERA & legal risk checks integrated on project pages',
                'Private by default: your income stays on this device',
              ].map((point) => (
                <li key={point} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                  <span className="text-xs font-medium leading-snug sm:text-sm">{point}</span>
                </li>
              ))}
            </ul>

            {/* Live architectural specification strip */}
            <dl className="grid grid-cols-2 gap-4 border-t border-[var(--border)] pt-5 sm:grid-cols-4">
              <div>
                <dt className="text-xs font-medium text-[var(--text-muted)]">Lowest rate</dt>
                <dd className="mt-1 font-mono text-xl font-semibold text-[var(--primary-strong)]">
                  {lowestRate != null ? `${lowestRate}%` : 'Live DB'}
                </dd>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {rateMeta.oldestDate ? `As of ${rateMeta.oldestDate}` : 'Admin-verified'}
                </p>
              </div>
              <div>
                <dt className="text-xs font-medium text-[var(--text-muted)]">Banks listed</dt>
                <dd className="mt-1 font-mono text-xl font-semibold text-[var(--text-primary)]">
                  {loadingProducts ? '...' : products.length}
                </dd>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">Active home loans</p>
              </div>
              <div>
                <dt className="text-xs font-medium text-[var(--text-muted)]">Max tenure</dt>
                <dd className="mt-1 font-mono text-xl font-semibold text-[var(--text-primary)]">
                  {FINANCE_DEFAULTS.maxTenureYears} yrs
                </dd>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">Capped by age</p>
              </div>
              <div>
                <dt className="text-xs font-medium text-[var(--text-muted)]">Max LTV</dt>
                <dd className="mt-1 font-mono text-xl font-semibold text-[var(--text-primary)]">Up to 90%</dd>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">Per RBI tiers</p>
              </div>
            </dl>
          </div>

          {/* Hero right: Instant Quote / Quick Check Card */}
          <div className="rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-[var(--shadow-md)] lg:col-span-5">
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
              <div>
                <h2
                  className="text-base font-bold text-[var(--text-primary)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Check your best loan offers
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Adjust inputs to update bank offers live below.
                </p>
              </div>
              <span className="rounded-[var(--radius-xs)] border border-[var(--success)]/30 bg-[var(--success-light)] px-2 py-1 text-xs font-semibold text-[var(--success)]">
                No CIBIL impact
              </span>
            </div>

            <div className="space-y-4">
              {/* Desired Loan Amount + Presets */}
              <div className="space-y-1.5">
                <label className="block space-y-1 text-xs">
                  <span className="flex items-center justify-between font-semibold text-[var(--text-primary)]">
                    <span>Required Loan Amount (INR)</span>
                    <span className="font-mono font-semibold text-[var(--primary-strong)]">{formatINR(loanAmount)}</span>
                  </span>
                  <input
                    inputMode="numeric"
                    value={formatIndianNumber(loanAmount)}
                    placeholder="e.g. 50,00,000"
                    onChange={(e) =>
                      setLoanAmount(Math.min(200_000_000, Number(e.target.value.replace(/\D/g, '')) || 0))
                    }
                    className="w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 font-mono text-sm font-semibold text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25"
                  />
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {LOAN_PRESETS.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => setLoanAmount(preset.value)}
                      aria-pressed={loanAmount === preset.value}
                      className={`min-h-8 cursor-pointer rounded-[var(--radius-xs)] border px-2.5 py-1 font-mono text-xs font-semibold transition-colors duration-150 ${
                        loanAmount === preset.value
                          ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                          : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Monthly Income & Age */}
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">Monthly income (INR)</span>
                  <input
                    inputMode="numeric"
                    placeholder="e.g. 1,50,000"
                    value={formatIndianNumber(finance.monthlyIncome)}
                    onChange={(e) =>
                      update({ monthlyIncome: Number(e.target.value.replace(/\D/g, '')) || 0 })
                    }
                    className="w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">Your age</span>
                  <input
                    inputMode="numeric"
                    placeholder="e.g. 32"
                    value={finance.age ? String(finance.age) : ''}
                    onChange={(e) => update({ age: Number(e.target.value.replace(/\D/g, '')) || 0 })}
                    className="w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] focus-visible:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25"
                  />
                </label>
              </div>

              {/* Employment toggle */}
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[var(--text-primary)]">Employment type</span>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    ['salaried', 'Salaried'],
                    ['self_employed', 'Self-employed'],
                  ] as [EmploymentType, string][]).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => update({ employment: val })}
                      aria-pressed={finance.employment === val}
                      className={`min-h-9 cursor-pointer rounded-[var(--radius-xs)] border px-3 py-2 text-xs font-semibold transition-colors duration-150 ${
                        finance.employment === val
                          ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* CIBIL score band selector */}
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[var(--text-primary)]">Credit score (CIBIL)</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {CREDIT_PILLS.map((pill) => (
                    <button
                      key={pill.value}
                      type="button"
                      onClick={() => update({ creditBand: pill.value })}
                      aria-pressed={finance.creditBand === pill.value}
                      className={`min-h-8 cursor-pointer rounded-[var(--radius-xs)] border px-2 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                        finance.creditBand === pill.value
                          ? 'border-[var(--primary-strong)] bg-[var(--primary-strong)] text-white'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Instant summary strip */}
              <div
                aria-live="polite"
                className="grid grid-cols-2 gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3"
              >
                <div>
                  <p className="text-xs text-[var(--text-muted)]">
                    Est. EMI ({emiSummary.rate}%, {finance.tenureYears}y)
                  </p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-[var(--text-primary)]">
                    {formatINR(emiSummary.emi)}/mo
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {eligibility ? 'Income loan limit' : 'Personal eligibility'}
                  </p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-[var(--primary-strong)]">
                    {eligibility ? formatINR(eligibility.incomeLoan) : 'Enter income & age'}
                  </p>
                </div>
              </div>

              {/* Primary CTAs */}
              <div className="flex flex-col gap-2 sm:flex-row">
                <a
                  href="#live-bank-offers"
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[var(--primary-hover)]"
                >
                  View Bank Offers
                </a>
                <button
                  type="button"
                  onClick={() => openCallback('loans_hub_hero')}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--text-primary)]"
                >
                  <PhoneCall className="h-3.5 w-3.5 text-[var(--primary-strong)]" aria-hidden="true" />
                  Free Advisor Call
                </button>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Inputs stay on this device and sync across project Finance tabs and Compare.
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-12 px-4 sm:px-6">
        {/* ── 2. Live Bank Offer Ledger ────────────────── */}
        <section id="live-bank-offers" aria-labelledby="offers-heading" className="scroll-mt-24 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <h2
              id="offers-heading"
              className="text-xl font-bold text-[var(--text-primary)] sm:text-2xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Home loan offers for {formatINR(loanAmount)} over {finance.tenureYears} years
            </h2>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {rateMeta.oldestDate && (
                <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-medium text-[var(--text-secondary)]">
                  Indicative rates as of {rateMeta.oldestDate}
                  {rateMeta.isStale && (
                    <AlertTriangle className="h-3.5 w-3.5 text-[var(--warning)]" aria-hidden="true" />
                  )}
                </span>
              )}
              <Link
                href="/loans/compare"
                className="font-semibold text-[var(--primary-strong)] underline underline-offset-4 hover:text-[var(--text-primary)]"
              >
                Full table view
              </Link>
            </div>
          </div>

          {/* Sort & Tenure Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Sort bank offers">
              <span className="mr-1 text-xs font-semibold text-[var(--text-muted)]">Sort by</span>
              {SORT_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSortKey(opt.key)}
                  aria-pressed={sortKey === opt.key}
                  className={`min-h-8 cursor-pointer rounded-[var(--radius-xs)] border px-3 py-1 text-xs font-semibold transition-colors duration-150 ${
                    sortKey === opt.key
                      ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                      : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5" role="group" aria-label="Loan tenure">
              <span className="text-xs font-semibold text-[var(--text-muted)]">Tenure</span>
              {[15, 20, 25, 30].map((yrs) => (
                <button
                  key={yrs}
                  type="button"
                  onClick={() => update({ tenureYears: yrs })}
                  aria-pressed={finance.tenureYears === yrs}
                  className={`min-h-8 cursor-pointer rounded-[var(--radius-xs)] border px-2.5 py-1 font-mono text-xs font-semibold transition-colors duration-150 ${
                    finance.tenureYears === yrs
                      ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  {yrs}y
                </button>
              ))}
            </div>
          </div>

          {/* Bank Offer Rows */}
          <div aria-live="polite" className="space-y-3">
            {loadingProducts ? (
              <div className="flex items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] py-12 text-[var(--text-muted)]">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            ) : productsFailed ? (
              <div className="rounded-xl border border-[var(--danger)]/30 bg-[var(--danger-light)] p-5 text-sm text-[var(--danger)]">
                Bank rates could not be loaded right now. Try refreshing shortly, or use the calculators below with your own rate.
              </div>
            ) : visibleQuotes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-6 text-center">
                <Landmark className="mx-auto h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
                <p className="mt-2 text-sm font-bold text-[var(--text-primary)]">
                  No bank offers match your current selection yet
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Adjust your CIBIL band or tenure above, or check back once bank rates are published by our team.
                </p>
              </div>
            ) : (
              visibleQuotes.map((q, index) => {
                const isBest = index === 0
                return (
                  <article
                    key={q.productId}
                    className={`rounded-[var(--radius)] border bg-[var(--surface)] p-4 transition-colors duration-150 sm:p-5 ${
                      isBest ? 'border-[var(--primary-strong)]/60 shadow-[var(--shadow-sm)]' : 'border-[var(--border)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-12">
                      {/* Bank Identity */}
                      <div className="space-y-1.5 lg:col-span-3">
                        <div className="flex items-start gap-2.5">
                          <Landmark className="mt-1 h-4 w-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-bold text-[var(--text-primary)] sm:text-base">
                              {q.bankName}
                            </h3>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                              <span>As of {q.rateAsOf}</span>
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
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {isBest && (
                            <span className="rounded-[var(--radius-xs)] bg-[var(--surface-dark)] px-2 py-0.5 text-xs font-semibold text-white">
                              Top ranked
                            </span>
                          )}
                          {ready && (
                            <span
                              className={`rounded-[var(--radius-xs)] border px-2 py-0.5 text-xs font-semibold ${
                                q.withinIncome
                                  ? 'border-[var(--success)]/30 bg-[var(--success-light)] text-[var(--success)]'
                                  : 'border-[var(--warning)]/30 bg-[var(--warning-light)] text-[var(--warning)]'
                              }`}
                            >
                              {q.withinIncome ? 'Within income' : 'Above income limit'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 4-column comparison metrics */}
                      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
                        <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                          <dt className="text-xs text-[var(--text-muted)]">Interest rate</dt>
                          <dd className="mt-0.5 font-mono text-base font-semibold text-[var(--primary-strong)]">
                            {q.ratePct}% <span className="font-sans text-xs font-normal text-[var(--text-muted)]">p.a.</span>
                          </dd>
                        </div>
                        <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                          <dt className="text-xs text-[var(--text-muted)]">Est. Monthly EMI</dt>
                          <dd className="mt-0.5 font-mono text-base font-semibold text-[var(--text-primary)]">
                            {formatINR(q.emi)}
                          </dd>
                        </div>
                        <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                          <dt className="text-xs text-[var(--text-muted)]">Fees (incl. GST)</dt>
                          <dd className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">
                            {formatINR(q.processingFee)}
                          </dd>
                        </div>
                        <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                          <dt className="text-xs text-[var(--text-muted)]">{holdingYears}-yr total cost</dt>
                          <dd className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">
                            {formatINR(q.totalCostOverHolding)}
                          </dd>
                        </div>
                      </dl>

                      {/* Right CTA */}
                      <div className="flex flex-col gap-1.5 lg:col-span-2">
                        <button
                          type="button"
                          onClick={() => openCallback(`loans_hub_offer_${q.productId}`)}
                          className="min-h-10 w-full cursor-pointer rounded-[var(--radius-xs)] bg-[var(--surface-dark)] px-3 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[var(--primary-strong)]"
                        >
                          Check with Advisor
                        </button>
                        <Link
                          href="/loans/compare"
                          className="text-center text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--primary-strong)]"
                        >
                          Compare details
                        </Link>
                      </div>
                    </div>
                  </article>
                )
              })
            )}
          </div>

          {sortedQuotes.length > 5 && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setShowAllOffers((prev) => !prev)}
                className="rounded-full border border-[var(--border)] bg-white px-5 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
              >
                {showAllOffers ? 'Show top 5 offers' : `Show all ${sortedQuotes.length} bank offers`}
              </button>
            </div>
          )}

          {comparison.skipped.length > 0 && (
            <p className="text-xs text-[var(--text-muted)]">
              Not shown: {comparison.skipped.map((s) => `${s.bankName} (${s.reason.toLowerCase()})`).join('; ')}.
            </p>
          )}
          {rateMeta.isStale && (
            <p className="text-xs text-amber-800">
              Some listed rates are older than 45 days. Confirm current rates and processing fees directly with the lender.
            </p>
          )}
        </section>

        {/* ── 3. Interactive Calculator Workbench (EMI + Affordability) ── */}
        <section aria-labelledby="calc-workbench-heading" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <h2
              id="calc-workbench-heading"
              className="text-xl font-bold text-[var(--text-primary)] sm:text-2xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Plan your EMI and home budget
            </h2>

            <div
              role="tablist"
              aria-label="Calculator mode"
              className="inline-flex self-start rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-1 text-xs font-semibold"
            >
              <button
                type="button"
                role="tab"
                aria-selected={calcTab === 'emi'}
                onClick={() => setCalcTab('emi')}
                className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] px-3.5 py-1.5 transition-colors duration-150 ${
                  calcTab === 'emi' ? 'bg-[var(--surface-dark)] text-white' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                EMI Calculator
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={calcTab === 'affordability'}
                onClick={() => setCalcTab('affordability')}
                className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] px-3.5 py-1.5 transition-colors duration-150 ${
                  calcTab === 'affordability' ? 'bg-[var(--surface-dark)] text-white' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                Affordability
              </button>
            </div>
          </div>

          <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
            {calcTab === 'emi' ? (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-6">
                  <label className="block space-y-1.5 text-xs">
                    <span className="flex justify-between font-bold text-[var(--text-primary)]">
                      <span>Loan amount</span>
                      <span className="font-mono font-semibold text-[var(--primary-strong)]">{formatINR(loanAmount)}</span>
                    </span>
                    <input
                      type="range"
                      min={500_000}
                      max={50_000_000}
                      step={100_000}
                      value={Math.min(50_000_000, Math.max(500_000, loanAmount))}
                      onChange={(e) => setLoanAmount(Number(e.target.value))}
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
                      <span>Loan tenure</span>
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
                  <Link
                    href="/loans/emi-calculator"
                    className="inline-flex items-center text-xs font-semibold text-[var(--primary-strong)] underline underline-offset-4 hover:text-[var(--text-primary)]"
                  >
                    Open full amortisation &amp; prepayment simulator
                  </Link>
                </div>

                <div aria-live="polite" className="space-y-4 lg:col-span-6">
                  {(() => {
                    const months = Math.round(finance.tenureYears * 12)
                    const exact = emiExact(loanAmount, finance.ratePct, months)
                    const emi = Math.round(exact)
                    const total = Math.round(exact * months)
                    const interest = Math.max(0, total - loanAmount)
                    const principalPct = total > 0 ? Math.round((loanAmount / total) * 100) : 50
                    return (
                      <>
                        <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-4 text-center">
                          <p className="text-xs font-semibold text-[var(--text-secondary)]">
                            Monthly Home Loan EMI
                          </p>
                          <p
                            className="mt-1 font-mono text-3xl font-bold text-[var(--primary-strong)]"
                          >
                            {formatINR(emi)}/mo
                          </p>
                        </div>

                        {/* Visual Principal vs Interest Bar */}
                        <div className="space-y-1.5">
                          <div className="flex h-2.5 w-full overflow-hidden rounded-[2px] bg-[var(--surface-raised)]">
                            <div
                              className="bg-[var(--surface-dark)]"
                              style={{ width: `${principalPct}%` }}
                            />
                            <div
                              className="bg-[var(--primary)]"
                              style={{ width: `${100 - principalPct}%` }}
                            />
                          </div>
                          <div className="flex justify-between text-xs font-medium text-[var(--text-secondary)]">
                            <span>Principal ({principalPct}%): {formatINR(loanAmount)}</span>
                            <span>Interest ({100 - principalPct}%): {formatINR(interest)}</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-4 py-3 text-sm">
                          <span className="font-medium text-[var(--text-secondary)]">Total amount payable</span>
                          <span className="font-mono font-semibold text-[var(--text-primary)]">{formatINR(total)}</span>
                        </div>
                      </>
                    )
                  })()}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-6">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1 text-xs">
                      <span className="font-bold text-[var(--text-primary)]">Monthly income (INR)</span>
                      <input
                        inputMode="numeric"
                        value={formatIndianNumber(finance.monthlyIncome)}
                        placeholder="e.g. 1,50,000"
                        onChange={(e) => update({ monthlyIncome: Number(e.target.value.replace(/\D/g, '')) || 0 })}
                        className="w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-bold text-[var(--text-primary)]">Savings (INR)</span>
                      <input
                        inputMode="numeric"
                        value={formatIndianNumber(finance.savings)}
                        placeholder="e.g. 20,00,000"
                        onChange={(e) => update({ savings: Number(e.target.value.replace(/\D/g, '')) || 0 })}
                        className="w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-bold text-[var(--text-primary)]">Existing EMIs (INR)</span>
                      <input
                        inputMode="numeric"
                        value={formatIndianNumber(finance.existingEmis)}
                        placeholder="e.g. 15,000"
                        onChange={(e) => update({ existingEmis: Number(e.target.value.replace(/\D/g, '')) || 0 })}
                        className="w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <span className="font-bold text-[var(--text-primary)]">Age</span>
                      <input
                        inputMode="numeric"
                        value={finance.age ? String(finance.age) : ''}
                        placeholder="e.g. 32"
                        onChange={(e) => update({ age: Number(e.target.value.replace(/\D/g, '')) || 0 })}
                        className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm"
                      />
                    </label>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <div className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface-raised)] p-0.5 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setReadyToMove(false)}
                        className={`rounded-full px-3 py-1 ${!readyToMove ? 'bg-[var(--primary)] text-white' : 'text-[var(--text-secondary)]'}`}
                      >
                        Under construction
                      </button>
                      <button
                        type="button"
                        onClick={() => setReadyToMove(true)}
                        className={`rounded-full px-3 py-1 ${readyToMove ? 'bg-[var(--primary)] text-white' : 'text-[var(--text-secondary)]'}`}
                      >
                        Ready to move
                      </button>
                    </div>
                    <Link
                      href="/loans/affordability"
                      className="inline-flex items-center text-xs font-semibold text-[var(--primary-strong)] underline underline-offset-4 hover:text-[var(--text-primary)]"
                    >
                      Full calculator
                    </Link>
                  </div>
                </div>

                <div aria-live="polite" className="space-y-4 lg:col-span-6">
                  {!eligibility ? (
                    <div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border-strong)] bg-[var(--background)] p-6 text-sm text-[var(--text-secondary)]">
                      Enter your monthly income, age, and available savings to see your affordable home budget and matching Pune projects.
                    </div>
                  ) : (
                    <>
                      <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-4 text-center">
                        <p className="text-xs font-semibold text-[var(--text-secondary)]">
                          Estimated affordable property price
                        </p>
                        <p
                          className="mt-1 font-mono text-3xl font-bold text-[var(--primary-strong)]"
                        >
                          {formatINR(eligibility.maxPrice)}
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-sm">
                        <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-3">
                          <p className="text-xs text-[var(--text-muted)]">Estimated loan</p>
                          <p className="font-mono font-semibold text-[var(--text-primary)]">{formatINR(eligibility.bestLoan)}</p>
                        </div>
                        <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-3">
                          <p className="text-xs text-[var(--text-muted)]">Est. Monthly EMI</p>
                          <p className="font-mono font-semibold text-[var(--text-primary)]">{formatINR(eligibility.emi)}/mo</p>
                        </div>
                      </div>
                      <Link
                        href={exploreBudgetHref(eligibility.maxPrice)}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#AE2E00]"
                      >
                        <Compass className="h-4 w-4" aria-hidden="true" />
                        Browse RERA-verified homes in this budget
                      </Link>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ── 4. Eligibility Criteria & Documents Checklist ── */}
        <section aria-labelledby="eligibility-docs-heading" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <h2
              id="eligibility-docs-heading"
              className="text-xl font-bold text-[var(--text-primary)] sm:text-2xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Home loan eligibility criteria &amp; documents
            </h2>

            <div
              role="tablist"
              aria-label="Applicant profile type"
              className="inline-flex self-start rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-1 text-xs font-semibold"
            >
              <button
                type="button"
                role="tab"
                aria-selected={eligibilityTab === 'salaried'}
                onClick={() => setEligibilityTab('salaried')}
                className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] px-3.5 py-1.5 transition-colors duration-150 ${
                  eligibilityTab === 'salaried' ? 'bg-[var(--surface-dark)] text-white' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Salaried
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={eligibilityTab === 'self_employed'}
                onClick={() => setEligibilityTab('self_employed')}
                className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] px-3.5 py-1.5 transition-colors duration-150 ${
                  eligibilityTab === 'self_employed' ? 'bg-[var(--surface-dark)] text-white' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                Self-employed
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Key Eligibility Rules Table */}
            <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-5">
              <div className="mb-3 flex items-center gap-2">
                <BadgePercent className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  General bank rules ({eligibilityTab === 'salaried' ? 'Salaried' : 'Self-employed'})
                </h3>
              </div>
              <dl className="divide-y divide-[var(--border)] text-sm">
                <div className="flex justify-between gap-3 py-2.5">
                  <dt className="text-[var(--text-secondary)]">Age range</dt>
                  <dd className="font-bold text-[var(--text-primary)]">
                    {FINANCE_DEFAULTS.minAge} to {FINANCE_DEFAULTS.maxAgeAtMaturity[eligibilityTab]} yrs at maturity
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2.5">
                  <dt className="text-[var(--text-secondary)]">Max tenure</dt>
                  <dd className="font-bold text-[var(--text-primary)]">
                    Up to {FINANCE_DEFAULTS.maxTenureYears} years
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2.5">
                  <dt className="text-[var(--text-secondary)]">Typical FOIR cap</dt>
                  <dd className="font-bold text-[var(--text-primary)]">
                    {Math.round(FINANCE_DEFAULTS.foirByBand.fair * 100)}% - {Math.round(FINANCE_DEFAULTS.foirByBand.excellent * 100)}% of income
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2.5">
                  <dt className="text-[var(--text-secondary)]">RBI LTV tiers</dt>
                  <dd className="text-right font-bold text-[var(--text-primary)]">
                    90% (&lt;=30L) · 80% (&lt;=75L) · 75% (&gt;75L)
                  </dd>
                </div>
                <div className="flex justify-between gap-3 py-2.5">
                  <dt className="text-[var(--text-secondary)]">Maharashtra taxes (est.)</dt>
                  <dd className="text-right font-bold text-[var(--text-primary)]">
                    {COST_DEFAULTS.stampDutyPct}% stamp + {COST_DEFAULTS.gstStandardPct}% GST (UC)
                  </dd>
                </div>
              </dl>
            </div>

            {/* Documents Checklist */}
            <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-7">
              <div className="mb-3 flex items-center gap-2">
                <FileText className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Documents typically required
                </h3>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {DOCUMENTS[eligibilityTab].map((docGroup) => (
                  <div
                    key={docGroup.group}
                    className="space-y-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3.5"
                  >
                    <p className="text-xs font-bold text-[var(--text-primary)]">{docGroup.group}</p>
                    <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                      {docGroup.items.map((item) => (
                        <li key={item} className="flex items-start gap-1.5">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── 5. Propcinity Advantage: RERA + Dedicated Tools ───────────── */}
        <section aria-labelledby="tools-grid-heading" className="space-y-4">
          <div className="rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface-dark)] p-5 text-[var(--text-inverse)] sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#4ADE80]" aria-hidden="true" />
                <div className="space-y-1">
                  <h2
                    id="tools-grid-heading"
                    className="text-base font-bold text-white"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    More than a rate table: RERA &amp; project-level finance checks
                  </h2>
                  <p className="max-w-2xl text-xs leading-relaxed text-[#C2BDB2] sm:text-sm">
                    Open any project on Propcinity and jump to <strong className="text-white">Home Loan &amp; Finance</strong> to inspect project-approved banks, pre-EMI carry cost while the home is built, delay stress, and RERA blockers side by side.
                  </p>
                </div>
              </div>
              <Link
                href="/explore"
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#AE2E00]"
              >
                <Building2 className="h-4 w-4" aria-hidden="true" />
                Explore Projects
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              {
                href: '/loans/affordability',
                title: 'Affordability Calculator',
                body: 'Calculate max property budget with stamp duty, registration, and GST included.',
                icon: Wallet,
              },
              {
                href: '/loans/emi-calculator',
                title: 'EMI & Prepayment Planner',
                body: 'Inspect yearly amortisation and see how extra monthly or lump-sum payments cut interest.',
                icon: Calculator,
              },
              {
                href: '/loans/compare',
                title: 'Full Bank Rate Comparison',
                body: 'Sortable bank comparison table with processing fees, income fit, and source links.',
                icon: Scale,
              },
            ].map((card) => {
              const Icon = card.icon
              return (
                <Link
                  key={card.href}
                  href={card.href}
                  className="group flex flex-col justify-between rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 transition-colors duration-150 hover:border-[var(--border-strong)]"
                >
                  <div className="space-y-2.5">
                    <Icon className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">{card.title}</h3>
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{card.body}</p>
                  </div>
                  <span className="mt-4 text-xs font-semibold text-[var(--primary-strong)] underline underline-offset-4 group-hover:text-[var(--text-primary)]">
                    Open tool
                  </span>
                </Link>
              )
            })}
          </div>
        </section>

        {/* ── 6. Home Loan Guides ───────────────────────────────────────── */}
        <section aria-labelledby="loans-guides-heading" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
              <h2
                id="loans-guides-heading"
                className="text-lg font-bold text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Home-loan guides
              </h2>
            </div>
            <Link href="/loans/guides" className="text-xs font-semibold text-[var(--primary-strong)] hover:underline">
              View all guides
            </Link>
          </div>

          {guides.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {guides.map((blog) => (
                <Link
                  key={blog.id}
                  href={`/blogs/${blog.slug}`}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-white p-4 transition-colors hover:border-[var(--primary)]/40"
                >
                  <div className="space-y-2">
                    {blog.category && (
                      <span className="inline-block rounded-full bg-[var(--surface-raised)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                        {blog.category}
                      </span>
                    )}
                    <h3 className="line-clamp-2 text-sm font-bold text-[var(--text-primary)]">
                      {blog.title}
                    </h3>
                    {blog.excerpt && (
                      <p className="line-clamp-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {blog.excerpt}
                      </p>
                    )}
                  </div>
                  <span className="mt-3 text-xs font-bold text-[var(--primary)]">Read guide</span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--border)] bg-white p-5 text-sm text-[var(--text-secondary)]">
              Guides on pre-EMI vs full EMI, RERA funding checks, and eligibility planning are being prepared.{' '}
              <Link href="/loans/guides" className="font-bold text-[var(--primary)] hover:underline">
                Explore upcoming topics
              </Link>
              .
            </div>
          )}
        </section>

        {/* ── 7. Home Loan FAQs Accordion ───────────────────────────────── */}
        <section aria-labelledby="loans-faq-heading" className="space-y-4">
          <h2
            id="loans-faq-heading"
            className="text-xl font-bold text-[var(--text-primary)] sm:text-2xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Frequently asked questions
          </h2>
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-white">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]/40"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                      {item.a}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        {/* ── 8. Advisor CTA + Estimate Disclaimer ──────────────────────── */}
        <LoanAdvisorCta triggerSource="loans_hub" />
      </div>

      <CallbackRequestSheet
        isOpen={callbackOpen}
        onClose={() => setCallbackOpen(false)}
        triggerSource={callbackSource}
      />
    </div>
  )
}
