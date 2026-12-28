'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRightLeft,
  BookOpen,
  Building2,
  Calculator,
  ChevronDown,
  FileCheck2,
  Landmark,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  FINANCE_DEFAULTS,
  quoteProducts,
  type BankProduct,
  type FinanceProfile,
  type ProductQuote,
} from '@/lib/finance-engine'
import {
  computeConsultantDiagnosis,
  deriveDefaultLoanAmount,
  oldestRateMeta,
  type BalanceTransferQuote,
  type LoanBoosterSuggestion,
} from '@/lib/loans-helpers'
import { useFinanceProfile } from '@/hooks/useFinanceProfile'
import { useProjectPriceParam } from '@/hooks/useProjectPriceParam'
import { formatINR } from '@/lib/finance-calculations'
import { storage, STORAGE_KEYS } from '@/lib/storage'
import CallbackRequestSheet from '@/components/conversion/CallbackRequestSheet'
import LoanProfileBar, { type LoanGoal } from '@/components/loans/LoanProfileBar'
import BankOfferDesk from '@/components/loans/BankOfferDesk'
import BalanceTransferPanel from '@/components/loans/BalanceTransferPanel'
import ShortlistFundingDesk from '@/components/loans/ShortlistFundingDesk'
import PrepaymentRateLab from '@/components/loans/PrepaymentRateLab'
import SanctionReadinessPanel from '@/components/loans/SanctionReadinessPanel'
import LoanAdvisorRail from '@/components/loans/LoanAdvisorRail'
import {
  DEFAULT_LOAN_DOC_CHECKLIST,
  DEFAULT_LOAN_FAQS,
  DEFAULT_LOAN_RULES,
  type SiteFaqItem,
  type SiteLoanDocChecklist,
  type SiteLoanRules,
} from '@/lib/site-settings-defaults'
import type { Blog } from '@/types/blog'

type WorkspaceTabId = 'offers' | 'transfer' | 'homes' | 'lab' | 'readiness'

const WORKSPACE_TABS: {
  id: WorkspaceTabId
  label: string
  shortLabel: string
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
}[] = [
  { id: 'offers', label: 'Bank Offer Desk', shortLabel: 'Offers', icon: Landmark },
  { id: 'transfer', label: 'Balance Transfer', shortLabel: 'Transfer', icon: ArrowRightLeft },
  { id: 'homes', label: 'My Homes Funding', shortLabel: 'My Homes', icon: Building2 },
  { id: 'lab', label: 'Prepayment & Stress', shortLabel: 'Prepay Lab', icon: Calculator },
  { id: 'readiness', label: 'Sanction & Docs', shortLabel: 'Docs & Steps', icon: FileCheck2 },
]

const FAQS: { q: string; a: string }[] = [
  {
    q: 'How do banks decide the maximum home loan I can get?',
    a: 'Banks apply the lower of two limits: the RBI Loan-to-Value (LTV) cap on the property price (90% up to Rs 30L, 80% up to Rs 75L, 75% above Rs 75L) and the loan amount supported by your monthly income after existing EMIs (FOIR limit) within your age maturity cap.',
  },
  {
    q: 'Does using this Loan Advisor affect my CIBIL score?',
    a: 'No. Every eligibility check, bank comparison, and balance transfer calculation runs locally in your browser without a bureau pull. Your financial inputs stay on your device unless you explicitly opt in to share a rounded summary on a callback request.',
  },
  {
    q: 'Why does MahaRERA status matter before choosing a bank?',
    a: 'Banks verify MahaRERA registration, expiry dates, commencement or occupancy certificates, and litigation before sanction. Even with strong income and CIBIL, an expired or unregistered RERA project can delay or block loan disbursement.',
  },
  {
    q: 'Is there a penalty for prepaying or transferring a floating-rate home loan?',
    a: 'Under RBI guidelines, banks and HFCs cannot charge prepayment or foreclosure penalties on floating-rate individual home loans. Balance transfer costs are primarily new lender processing fees and state MODT/legal charges.',
  },
]

export default function LoansHubClient({
  guides,
  loanRules = DEFAULT_LOAN_RULES,
  loanFaqs = DEFAULT_LOAN_FAQS,
  loanDocChecklist = DEFAULT_LOAN_DOC_CHECKLIST,
}: {
  guides: Blog[]
  loanRules?: SiteLoanRules
  loanFaqs?: SiteFaqItem[]
  loanDocChecklist?: SiteLoanDocChecklist
}) {
  const { finance, update, ready } = useFinanceProfile()
  const projectPrice = useProjectPriceParam()

  const [goal, setGoal] = useState<LoanGoal>('new_loan')
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('offers')
  const [loanAmountOverride, setLoanAmountOverride] = useState<number | null>(null)
  const defaultLoanAmount = useMemo(
    () => deriveDefaultLoanAmount(finance, ready, projectPrice),
    [finance, ready, projectPrice],
  )
  const loanAmount = loanAmountOverride ?? defaultLoanAmount
  const setLoanAmount = (next: number) => setLoanAmountOverride(next)
  const [womanCoApplicant, setWomanCoApplicant] = useState(false)
  const [holdingYears] = useState(FINANCE_DEFAULTS.holdingYears)
  const [selectedBankId, setSelectedBankId] = useState<string | null>(null)
  const [checkedDocs, setCheckedDocs] = useState<string[]>([])
  const [openFaq, setOpenFaq] = useState<number | null>(null)
  const [showGuidesFaq, setShowGuidesFaq] = useState(false)

  const [products, setProducts] = useState<BankProduct[]>([])
  const [btProducts, setBtProducts] = useState<BankProduct[]>([])
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [productsFailed, setProductsFailed] = useState(false)

  const [callbackOpen, setCallbackOpen] = useState(false)
  const [callbackSource, setCallbackSource] = useState('loans_advisor')
  const [callbackBank, setCallbackBank] = useState<string | undefined>(undefined)
  const [callbackProductId, setCallbackProductId] = useState<string | undefined>(undefined)
  const tabBarRef = useRef<HTMLDivElement>(null)

  const assumptions = useMemo(
    () => ({
      ...FINANCE_DEFAULTS,
      foirByBand: loanRules.foirByBand,
    }),
    [loanRules.foirByBand],
  )

  useEffect(() => {
    let alive = true
    const savedDocs = storage.get<string[]>(STORAGE_KEYS.LOAN_DOCS_CHECKED, [])
    void Promise.resolve().then(() => {
      if (alive && Array.isArray(savedDocs)) setCheckedDocs(savedDocs)
    })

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

    fetch('/api/loan-products?type=balance_transfer')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { products?: BankProduct[] } | null) => {
        if (alive && Array.isArray(d?.products) && d.products.length > 0) {
          setBtProducts(d.products)
        }
      })
      .catch(() => {})

    return () => {
      alive = false
    }
  }, [])

  // Apply per-bank woman co-applicant concession (fallback to admin loan rules default) when toggled
  const adjustedProducts = useMemo(() => {
    if (!womanCoApplicant) return products
    return products.map((p) => {
      const discount = p.womanConcessionPct ?? loanRules.defaultWomanConcessionPct
      if (!(discount > 0)) return p
      const nextRates: BankProduct['rateByBand'] = {}
      for (const [band, rate] of Object.entries(p.rateByBand)) {
        if (typeof rate === 'number') {
          nextRates[band as keyof BankProduct['rateByBand']] = Math.max(5, Math.round((rate - discount) * 100) / 100)
        }
      }
      return { ...p, rateByBand: nextRates }
    })
  }, [products, womanCoApplicant, loanRules.defaultWomanConcessionPct])

  // Fall back to age 30 for browsing bank rates before user types their age
  const quoteProfile: FinanceProfile = useMemo(
    () => ({
      ...finance,
      age: finance.age >= FINANCE_DEFAULTS.minAge ? finance.age : 30,
    }),
    [finance],
  )

  const comparison = useMemo(
    () => quoteProducts(loanAmount, finance.tenureYears, quoteProfile, adjustedProducts, assumptions, holdingYears),
    [loanAmount, finance.tenureYears, quoteProfile, adjustedProducts, assumptions, holdingYears],
  )

  const rateMeta = useMemo(() => oldestRateMeta(products), [products])
  const lowestRate = useMemo(
    () => (comparison.quotes.length > 0 ? Math.min(...comparison.quotes.map((q) => q.ratePct)) : null),
    [comparison.quotes],
  )

  const effectiveRate = lowestRate ?? finance.ratePct

  const diagnosis = useMemo(
    () =>
      computeConsultantDiagnosis({
        profile: finance,
        targetLoan: loanAmount,
        ratePct: effectiveRate,
        tenureYears: finance.tenureYears,
      }),
    [finance, loanAmount, effectiveRate],
  )

  const selectedBank: ProductQuote | null = useMemo(() => {
    if (selectedBankId) {
      const found = comparison.quotes.find((q) => q.productId === selectedBankId)
      if (found) return found
    }
    return comparison.quotes[0] ?? null
  }, [comparison.quotes, selectedBankId])

  // Estimate document readiness percentage for the Advisor Rail
  const totalExpectedDocs = 7 + (finance.coApplicantIncome && finance.coApplicantIncome > 0 ? 1 : 0)
  const docReadinessPct = Math.min(100, Math.round((checkedDocs.length / totalExpectedDocs) * 100))

  const handleGoalChange = (nextGoal: LoanGoal) => {
    setGoal(nextGoal)
    setActiveTab(nextGoal === 'balance_transfer' ? 'transfer' : 'offers')
  }

  const handleSelectTab = (tabId: WorkspaceTabId) => {
    setActiveTab(tabId)
    if (tabId === 'transfer') setGoal('balance_transfer')
    else if (tabId === 'offers') setGoal('new_loan')

    const container = tabBarRef.current
    const el = container?.querySelector<HTMLElement>(`[data-loan-tab="${tabId}"]`)
    if (container && el) {
      const targetLeft = el.offsetLeft - (container.clientWidth - el.offsetWidth) / 2
      container.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' })
    }
  }

  const handleApplyBooster = (booster: LoanBoosterSuggestion) => {
    if (booster.id === 'co_applicant') {
      const prev = finance.coApplicantIncome ?? 0
      update({ coApplicantIncome: prev + 60_000 })
      toast('Simulated +60,000/mo co-applicant income', {
        action: { label: 'Undo', onClick: () => update({ coApplicantIncome: prev }) },
      })
      return
    }
    if (booster.id === 'close_emis') {
      const prev = finance.existingEmis
      update({ existingEmis: 0 })
      toast('Simulated closing existing monthly EMIs', {
        action: { label: 'Undo', onClick: () => update({ existingEmis: prev }) },
      })
      return
    }
    if (booster.id === 'extend_tenure') {
      const prev = finance.tenureYears
      const nextTenure = Math.min(30, diagnosis.maxAllowedYears)
      update({ tenureYears: nextTenure })
      toast(`Extended loan tenure to ${nextTenure} years`, {
        action: { label: 'Undo', onClick: () => update({ tenureYears: prev }) },
      })
      return
    }
    if (booster.id === 'woman_concession') {
      setWomanCoApplicant(true)
      toast('Applied 0.05% woman co-applicant rate concession across offers')
    }
  }

  const handleToggleDoc = (docId: string) => {
    setCheckedDocs((prev) => {
      const next = prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
      storage.set(STORAGE_KEYS.LOAN_DOCS_CHECKED, next)
      return next
    })
  }

  const openCallback = (source: string, bankName?: string, productId?: string) => {
    setCallbackSource(source)
    setCallbackBank(bankName ?? selectedBank?.bankName)
    setCallbackProductId(productId ?? selectedBank?.productId)
    setCallbackOpen(true)
  }

  const handleRequestAdvisorForBank = (quote: ProductQuote) => {
    setSelectedBankId(quote.productId)
    openCallback(`loans_advisor_bank_${quote.productId}`, quote.bankName, quote.productId)
  }

  const handleRequestTransfer = (quote: BalanceTransferQuote) => {
    setSelectedBankId(quote.productId)
    openCallback(`loans_advisor_bt_${quote.productId}`, quote.bankName, quote.productId)
  }

  return (
    <div className="pb-14">
      {projectPrice && (
        <div className="border-b border-[var(--primary-strong)]/20 bg-[var(--primary-light)] px-4 py-2 text-xs text-[var(--text-primary)]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 sm:px-2">
            <span>
              Prefilled from selected project price <strong className="font-mono">{formatINR(projectPrice)}</strong> (estimated loan <strong className="font-mono">{formatINR(loanAmount)}</strong>).
            </span>
            {loanAmountOverride !== null && (
              <button
                type="button"
                onClick={() => setLoanAmountOverride(null)}
                className="font-semibold text-[var(--primary-strong)] hover:underline"
              >
                Reset to project price
              </button>
            )}
          </div>
        </div>
      )}
      {/* 1. Functional Borrower Profile Strip & Consultant Verdict */}
      <LoanProfileBar
        goal={goal}
        onGoalChange={handleGoalChange}
        loanAmount={loanAmount}
        onLoanAmountChange={setLoanAmount}
        finance={finance}
        onUpdateFinance={update}
        womanCoApplicant={womanCoApplicant}
        onToggleWomanCoApplicant={() => setWomanCoApplicant((v) => !v)}
        diagnosis={diagnosis}
        lowestRate={lowestRate}
        bankCount={products.length}
        onApplyBooster={handleApplyBooster}
      />

      {/* 2. Solid Opaque 5-Tab Workspace Navigation Bar */}
      <div className="sticky top-16 z-30 border-b border-[var(--border)] bg-[var(--surface)]">
        <div
          ref={tabBarRef}
          role="tablist"
          aria-label="Loan advisor workspace tabs"
          className="mx-auto flex max-w-6xl items-center gap-1.5 overflow-x-auto scrollbar-hide px-4 py-2 sm:px-6"
        >
          {WORKSPACE_TABS.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                data-loan-tab={tab.id}
                aria-selected={isActive}
                onClick={() => handleSelectTab(tab.id)}
                className={`inline-flex min-h-10 shrink-0 cursor-pointer touch-manipulation select-none items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-xs)] border px-3 py-1.5 text-xs font-semibold transition-colors [-webkit-tap-highlight-color:transparent] ${
                  isActive
                    ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                    : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
                {tab.id === 'offers' && comparison.quotes.length > 0 && (
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      isActive ? 'bg-white/20 text-white' : 'bg-[var(--surface)] text-[var(--text-muted)]'
                    }`}
                  >
                    {comparison.quotes.length}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* 3. Main 2-Column Workspace (Active Tool + Persistent Advisor Rail) */}
      <div className="mx-auto max-w-6xl px-4 pt-5 sm:px-6">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-8" style={{ overflowAnchor: 'none' }}>
            {activeTab === 'offers' && (
              <BankOfferDesk
                loanAmount={loanAmount}
                tenureYears={finance.tenureYears}
                holdingYears={holdingYears}
                quotes={comparison.quotes}
                skipped={comparison.skipped}
                loading={loadingProducts}
                failed={productsFailed}
                ready={ready}
                womanCoApplicant={womanCoApplicant}
                onToggleWomanCoApplicant={() => setWomanCoApplicant((v) => !v)}
                rateMeta={rateMeta}
                selectedBankId={selectedBank?.productId ?? null}
                onSelectBank={(q) => {
                  setSelectedBankId(q.productId)
                  toast.success(`Selected ${q.bankName} (${q.ratePct}%) in your active plan`)
                }}
                onRequestAdvisorForBank={handleRequestAdvisorForBank}
              />
            )}

            {activeTab === 'transfer' && (
              <BalanceTransferPanel
                outstandingLoan={loanAmount}
                onOutstandingLoanChange={setLoanAmount}
                profile={quoteProfile}
                products={btProducts.length > 0 ? btProducts : products}
                womanCoApplicant={womanCoApplicant}
                onRequestTransfer={handleRequestTransfer}
              />
            )}

            {activeTab === 'homes' && (
              <ShortlistFundingDesk
                profile={finance}
                ratePct={effectiveRate}
                tenureYears={finance.tenureYears}
                onConsultProject={(projectName) =>
                  openCallback(`loans_advisor_project_${projectName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32)}`)
                }
              />
            )}

            {activeTab === 'lab' && (
              <PrepaymentRateLab
                loanAmount={loanAmount}
                onLoanAmountChange={setLoanAmount}
                ratePct={finance.ratePct}
                onRatePctChange={(r) => update({ ratePct: r })}
                tenureYears={finance.tenureYears}
                onTenureYearsChange={(y) => update({ tenureYears: y })}
                monthlyIncome={finance.monthlyIncome + (finance.coApplicantIncome ?? 0)}
                existingEmis={finance.existingEmis}
              />
            )}

            {activeTab === 'readiness' && (
              <SanctionReadinessPanel
                employment={finance.employment}
                onEmploymentChange={(emp) => update({ employment: emp })}
                hasCoApplicant={Boolean(finance.coApplicantIncome && finance.coApplicantIncome > 0)}
                checkedIds={checkedDocs}
                onToggleDoc={handleToggleDoc}
                loanAmount={loanAmount}
                eligibleLoan={diagnosis.eligibleLoan}
                selectedBankName={selectedBank?.bankName ?? null}
                selectedRatePct={selectedBank?.ratePct ?? null}
                checklist={loanDocChecklist}
              />
            )}
          </div>

          {/* Persistent Advisor Desk Rail */}
          <div className="lg:sticky lg:top-32 lg:col-span-4">
            <LoanAdvisorRail
              goal={goal}
              loanAmount={loanAmount}
              tenureYears={finance.tenureYears}
              selectedBank={selectedBank}
              docReadinessPct={docReadinessPct}
              onRequestCallback={openCallback}
            />
          </div>
        </div>

        {/* 4. Compact Reference Drawer: Home Loan Guides & FAQs (keeps page focused on workspace) */}
        <section aria-labelledby="loan-reference-heading" className="mt-10 border-t border-[var(--border)] pt-6">
          <button
            type="button"
            onClick={() => setShowGuidesFaq((v) => !v)}
            aria-expanded={showGuidesFaq}
            className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left transition-colors hover:border-[var(--border-strong)]"
          >
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
              <h2 id="loan-reference-heading" className="text-sm font-bold text-[var(--text-primary)]">
                Home Loan Reference: Rules, Guides &amp; FAQs
              </h2>
            </div>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${showGuidesFaq ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          {showGuidesFaq && (
            <div className="mt-4 space-y-6">
              {guides.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      Featured Guides
                    </h3>
                    <Link href="/loans/guides" className="text-xs font-semibold text-[var(--primary-strong)] hover:underline">
                      All guides
                    </Link>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    {guides.map((blog) => (
                      <Link
                        key={blog.id}
                        href={`/blogs/${blog.slug}`}
                        className="flex flex-col justify-between rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 transition-colors hover:border-[var(--border-strong)]"
                      >
                        <div className="space-y-1.5">
                          <h4 className="line-clamp-2 text-sm font-bold text-[var(--text-primary)]">{blog.title}</h4>
                          {blog.excerpt && (
                            <p className="line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                              {blog.excerpt}
                            </p>
                          )}
                        </div>
                        <span className="mt-2.5 text-xs font-semibold text-[var(--primary-strong)]">Read guide</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
                {loanFaqs.map((item, idx) => {
                  const isOpen = openFaq === idx
                  return (
                    <div key={item.question}>
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        aria-expanded={isOpen}
                        className="flex w-full cursor-pointer items-center justify-between gap-4 px-4 py-3.5 text-left text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--background)] sm:text-sm"
                      >
                        <span>{item.question}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <div className="px-4 pb-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {item.answer}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      <CallbackRequestSheet
        isOpen={callbackOpen}
        onClose={() => setCallbackOpen(false)}
        triggerSource={callbackSource}
        requestedLoanAmount={loanAmount}
        bankProductId={callbackProductId}
        chosenBank={callbackBank}
      />
    </div>
  )
}
