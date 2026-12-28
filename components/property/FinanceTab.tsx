'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Landmark,
  ShieldAlert,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react'
import type { Project } from '@/types/project'
import type { FinanceTabId } from '@/lib/project-tabs'
import {
  buildOffers,
  constructionCarry,
  deriveRiskFlags,
  planFunding,
  rateShock,
  simulatePrepayment,
  type BankProduct,
  type FundingVerdict,
} from '@/lib/finance-engine'
import { rateAgeDays } from '@/lib/loan-product-schema'
import { formatINR } from '@/lib/finance-calculations'
import { useFinanceProfile } from '@/hooks/useFinanceProfile'
import { useGuestMode } from '@/hooks/useGuestMode'
import FinanceProfileForm from '@/components/finance/FinanceProfileForm'
import CostOfOwnershipPanel from '@/components/property/CostOfOwnershipPanel'
import RiskFlags from '@/components/property/RiskFlags'
import { centerItemInScrollStrip, stepIndex } from '@/lib/scroll-strip'

const VERDICT: Record<FundingVerdict, { title: string; cls: string }> = {
  ready: { title: 'This fits your finances comfortably.', cls: 'border-[var(--success)]/30 bg-[var(--success-light)] text-[var(--success)]' },
  tight: { title: 'Affordable, but your budget will be tight.', cls: 'border-[var(--warning)]/30 bg-[var(--warning-light)] text-[var(--warning)]' },
  short: { title: 'You are short on upfront cash for this home.', cls: 'border-[var(--danger)]/30 bg-[var(--danger-light)] text-[var(--danger)]' },
  not_eligible: { title: 'A home loan looks unlikely with these inputs.', cls: 'border-[var(--danger)]/30 bg-[var(--danger-light)] text-[var(--danger)]' },
}
const BINDING = {
  ltv: 'The loan is capped at the regulatory share of the price.',
  income: 'Your income limits the loan amount, not the price.',
  tenure: 'No loan tenure is available for your age.',
} as const
const STALE_AFTER_DAYS = 45

type OfferLimit = 3 | 5 | 'all'

interface FinanceTabDef {
  id: FinanceTabId
  label: string
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
}

const ALL_FINANCE_TABS: FinanceTabDef[] = [
  { id: 'cost-emi', label: 'Cost & EMI', icon: Calculator },
  { id: 'eligibility', label: 'Eligibility & Plan', icon: Wallet },
  { id: 'offers', label: 'Top Loan Options', icon: Landmark },
  { id: 'carry', label: 'Pre-EMI & Delay', icon: Clock },
  { id: 'what-if', label: 'What-If & Prepay', icon: SlidersHorizontal },
  { id: 'risk', label: 'Loan Risk (RERA)', icon: ShieldAlert },
]

export default function FinanceTab({
  project,
  selectedUnitId,
  onSelectUnitId,
}: {
  project: Project
  selectedUnitId?: string
  onSelectUnitId?: (unitId: string) => void
}) {
  const { finance, update, saveToAccount, setSaveToAccount, ready } = useFinanceProfile()
  const { isGuest, isChecking } = useGuestMode()
  const [internalUnitId, setInternalUnitId] = useState(project.unitConfigs[0]?.id ?? '')
  const unitId = selectedUnitId ?? internalUnitId
  const setUnitId = (nextId: string) => {
    setInternalUnitId(nextId)
    onSelectUnitId?.(nextId)
  }
  const [activeFinanceTab, setActiveFinanceTab] = useState<FinanceTabId>('cost-emi')
  const [extraMonthly, setExtraMonthly] = useState(0)
  const [products, setProducts] = useState<BankProduct[]>([])
  const [productsFailed, setProductsFailed] = useState(false)
  const [offerLimit, setOfferLimit] = useState<OfferLimit>(5)
  const [activeOfferIndex, setActiveOfferIndex] = useState(0)
  const offersScrollRef = useRef<HTMLDivElement>(null)
  const financeTabsRef = useRef<HTMLDivElement>(null)
  const unitConfigsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let alive = true
    fetch('/api/loan-products')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('bad status'))))
      .then((d: { products?: BankProduct[] }) => { if (alive) setProducts(d.products ?? []) })
      .catch(() => { if (alive) setProductsFailed(true) })
    return () => { alive = false }
  }, [])

  const unit = project.unitConfigs.find((u) => u.id === unitId) ?? project.unitConfigs[0]
  const risk = useMemo(() => deriveRiskFlags(project), [project])

  const visibleFinanceTabs = useMemo(
    () =>
      ALL_FINANCE_TABS.filter((tab) => {
        if (tab.id === 'carry') return project.constructionStatus !== 'ready_to_move'
        return true
      }),
    [project.constructionStatus],
  )

  const plan = useMemo(
    () => (unit && ready ? planFunding(project, unit, finance, { ratePct: finance.ratePct, tenureYears: finance.tenureYears }) : null),
    [project, unit, finance, ready],
  )
  const offers = useMemo(
    () => (plan && risk.level !== 'blocked' ? buildOffers(project, plan, finance, products) : null),
    [project, plan, finance, products, risk.level],
  )
  const carry = useMemo(
    () => (plan ? constructionCarry(project, plan.eligibleLoan, plan.ratePct, finance) : null),
    [project, plan, finance],
  )
  const prepay = useMemo(
    () => (plan && extraMonthly > 0 ? simulatePrepayment(plan.eligibleLoan, plan.ratePct, plan.tenureMonths, extraMonthly) : null),
    [plan, extraMonthly],
  )
  const oldestRate = products.reduce((max, p) => Math.max(max, rateAgeDays(p.rateAsOf)), 0)

  if (!unit) {
    return (
      <p className="text-sm italic text-[var(--text-muted)]">
        Pricing is not available for this project yet.
      </p>
    )
  }

  const activeUnitIndex = Math.max(
    0,
    project.unitConfigs.findIndex((u) => u.id === unit.id),
  )
  const prevUnit = activeUnitIndex > 0 ? project.unitConfigs[activeUnitIndex - 1] : null
  const nextUnit =
    activeUnitIndex < project.unitConfigs.length - 1
      ? project.unitConfigs[activeUnitIndex + 1]
      : null

  const selectUnit = (nextUnitId: string) => {
    setUnitId(nextUnitId)
    const container = unitConfigsRef.current
    const chipEl = container?.querySelector<HTMLElement>(`[data-unit-id="${CSS.escape(nextUnitId)}"]`)
    centerItemInScrollStrip(container, chipEl)
  }

  const activeIndex = Math.max(
    0,
    visibleFinanceTabs.findIndex((t) => t.id === activeFinanceTab),
  )
  const resolvedTab = visibleFinanceTabs[activeIndex]?.id ?? 'cost-emi'
  const prevTab = activeIndex > 0 ? visibleFinanceTabs[activeIndex - 1] : null
  const nextTab = activeIndex < visibleFinanceTabs.length - 1 ? visibleFinanceTabs[activeIndex + 1] : null

  const selectFinanceTab = (tabId: FinanceTabId) => {
    setActiveFinanceTab(tabId)
    const container = financeTabsRef.current
    const tabEl = container?.querySelector<HTMLElement>(`[data-finance-tab="${tabId}"]`)
    centerItemInScrollStrip(container, tabEl)
  }

  const handleFinanceTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let targetIndex: number | null = null
    if (event.key === 'ArrowRight') targetIndex = (idx + 1) % visibleFinanceTabs.length
    else if (event.key === 'ArrowLeft') targetIndex = (idx - 1 + visibleFinanceTabs.length) % visibleFinanceTabs.length
    else if (event.key === 'Home') targetIndex = 0
    else if (event.key === 'End') targetIndex = visibleFinanceTabs.length - 1
    if (targetIndex === null) return
    event.preventDefault()
    const target = visibleFinanceTabs[targetIndex]
    selectFinanceTab(target.id)
    financeTabsRef.current?.querySelector<HTMLButtonElement>(`[data-finance-tab="${target.id}"]`)?.focus()
  }

  const openAdvisor = () =>
    window.dispatchEvent(new CustomEvent('open-qualification-sheet', { detail: { unitConfig: unit, source: 'finance_tab' } }))

  const visibleOffers = offers
    ? offerLimit === 'all'
      ? offers.offers
      : offers.offers.slice(0, offerLimit)
    : []
  const bestCost = offers?.offers[0]?.totalCostOverHolding ?? 0
  const clampedOfferIndex = Math.min(activeOfferIndex, Math.max(0, visibleOffers.length - 1))

  const stepOffer = (delta: -1 | 1) => {
    if (visibleOffers.length <= 1) return
    const nextIdx = stepIndex(clampedOfferIndex, delta, visibleOffers.length)
    setActiveOfferIndex(nextIdx)
    const cardEl = offersScrollRef.current?.querySelector<HTMLElement>(`[data-offer-index="${nextIdx}"]`)
    centerItemInScrollStrip(offersScrollRef.current, cardEl)
  }

  return (
    <div className="space-y-5">
      {/* ── Project Configuration Selector (applies across all Finance sub-tabs) ── */}
      <div className="space-y-2.5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--background)] p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[var(--text-primary)]">
            Select configuration to check EMI &amp; loan plan
          </p>
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--primary-strong)]">
            <span>{unit.type}</span>
            <span className="font-mono text-[var(--text-secondary)]">{unit.area} sqft</span>
            <span className="font-mono">{formatINR(unit.price)}</span>
          </span>
        </div>

        {project.unitConfigs.length > 1 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => prevUnit && selectUnit(prevUnit.id)}
              disabled={!prevUnit}
              aria-label={prevUnit ? `Switch to ${prevUnit.type}` : 'Previous configuration'}
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] transition-colors hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <div
              ref={unitConfigsRef}
              role="group"
              aria-label="Select project unit configuration"
              className="flex flex-1 items-center gap-2 overflow-x-auto scrollbar-hide py-0.5"
            >
              {project.unitConfigs.map((u) => {
                const selected = u.id === unit.id
                return (
                  <button
                    key={u.id}
                    type="button"
                    data-unit-id={u.id}
                    onClick={() => selectUnit(u.id)}
                    aria-pressed={selected}
                    className={`shrink-0 cursor-pointer rounded-[var(--radius-sm)] border px-3 py-2 text-left transition-colors duration-150 ${
                      selected
                        ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white shadow-[var(--shadow-sm)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <p className="text-xs font-bold leading-tight">{u.type}</p>
                    <p className={`mt-0.5 flex items-center gap-1.5 font-mono text-[11px] font-medium ${selected ? 'text-white/85' : 'text-[var(--text-muted)]'}`}>
                      <span>{u.area} sqft</span>
                      <span>{formatINR(u.price)}</span>
                    </p>
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              onClick={() => nextUnit && selectUnit(nextUnit.id)}
              disabled={!nextUnit}
              aria-label={nextUnit ? `Switch to ${nextUnit.type}` : 'Next configuration'}
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] transition-colors hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* ── Horizontal Finance Sub-section Selector ── */}
      <div className="border-y border-[var(--border)] bg-[var(--background)] -mx-5 px-5 sm:-mx-6 sm:px-6">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => prevTab && selectFinanceTab(prevTab.id)}
            disabled={!prevTab}
            aria-label={prevTab ? `Switch to ${prevTab.label}` : 'Previous finance section'}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] transition-colors hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <div
            ref={financeTabsRef}
            role="tablist"
            aria-label="Finance sections"
            className="flex flex-1 items-center gap-1.5 overflow-x-auto py-2.5 scrollbar-hide"
          >
            {visibleFinanceTabs.map((tab, idx) => {
              const Icon = tab.icon
              const isActive = resolvedTab === tab.id
              return (
                <button
                  key={tab.id}
                  id={`finance-tab-${tab.id}`}
                  role="tab"
                  type="button"
                  data-finance-tab={tab.id}
                  aria-selected={isActive}
                  aria-controls={`finance-panel-${tab.id}`}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => selectFinanceTab(tab.id)}
                  onKeyDown={(e) => handleFinanceTabKeyDown(e, idx)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-xs)] border px-3.5 py-2 text-xs font-semibold transition-colors duration-150 ${
                    isActive
                      ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white shadow-[var(--shadow-sm)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>{tab.label}</span>
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={() => nextTab && selectFinanceTab(nextTab.id)}
            disabled={!nextTab}
            aria-label={nextTab ? `Switch to ${nextTab.label}` : 'Next finance section'}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] transition-colors hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* ── Active Horizontal Finance Panel ── */}
      <div
        role="tabpanel"
        id={`finance-panel-${resolvedTab}`}
        aria-labelledby={`finance-tab-${resolvedTab}`}
        className="min-h-[220px]"
      >
        {resolvedTab === 'cost-emi' && (
          <div className="space-y-4">
            <CostOfOwnershipPanel project={project} unit={unit} />
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] px-4 py-3 text-xs">
              <span className="text-[var(--text-secondary)]">
                Want bank-by-bank offers and exact loan eligibility for {unit.type}?
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => selectFinanceTab('eligibility')}
                  className="font-semibold text-[var(--primary-strong)] hover:underline"
                >
                  Check eligibility
                </button>
                <button
                  type="button"
                  onClick={() => selectFinanceTab('offers')}
                  className="font-semibold text-[var(--primary-strong)] hover:underline"
                >
                  Compare top bank offers
                </button>
              </div>
            </div>
          </div>
        )}

        {resolvedTab === 'eligibility' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <section className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
                <h3 className="text-sm font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                  Your finances
                </h3>
                <Link
                  href="/profile/preferences#finances"
                  className="text-xs font-semibold text-[var(--primary-strong)] hover:underline"
                >
                  Manage in Preferences
                </Link>
              </div>
              <FinanceProfileForm
                finance={finance}
                onChange={update}
                showRent={project.constructionStatus !== 'ready_to_move'}
                showAccountSync={!isChecking && !isGuest}
                saveToAccount={saveToAccount}
                onSaveToAccountChange={setSaveToAccount}
              />
            </section>

            <section aria-live="polite" className="space-y-3 lg:col-span-5">
              {!plan ? (
                <div className="rounded-[var(--radius)] border border-dashed border-[var(--border-strong)] bg-[var(--background)] p-5 text-sm text-[var(--text-secondary)]">
                  Enter your monthly income and age to see what you can borrow and what {unit.type} really costs you.
                </div>
              ) : (
                <>
                  <div className={`rounded-[var(--radius-sm)] border p-4 ${VERDICT[plan.verdict].cls}`}>
                    <p className="font-bold">{VERDICT[plan.verdict].title}</p>
                    <p className="mt-1 text-xs">{BINDING[plan.bindingLimit]}</p>
                  </div>
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-3">
                      <dt className="text-xs text-[var(--text-muted)]">Loan you can get</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-[var(--text-primary)]">{formatINR(plan.eligibleLoan)}</dd>
                    </div>
                    <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-3">
                      <dt className="text-xs text-[var(--text-muted)]">Monthly EMI</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-[var(--text-primary)]">{formatINR(plan.emi)}</dd>
                    </div>
                    <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-3">
                      <dt className="text-xs text-[var(--text-muted)]">Cash needed from you</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-[var(--text-primary)]">{formatINR(Math.max(0, plan.cashNeeded))}</dd>
                    </div>
                    <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-3">
                      <dt className="text-xs text-[var(--text-muted)]">
                        {plan.surplus >= 0 ? 'Savings left over' : 'Savings shortfall'}
                      </dt>
                      <dd className="mt-0.5 font-mono font-semibold text-[var(--text-primary)]">{formatINR(Math.abs(plan.surplus))}</dd>
                    </div>
                  </dl>
                  {plan.emiToIncome != null && (
                    <p className="text-xs text-[var(--text-secondary)]">
                      All EMIs would be <span className="font-mono font-semibold text-[var(--text-primary)]">{Math.round(plan.emiToIncome * 100)}%</span> of your income.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => selectFinanceTab('offers')}
                    className="w-full rounded-[var(--radius-xs)] border border-[var(--primary-strong)]/30 bg-[var(--primary-light)] px-4 py-2.5 text-xs font-semibold text-[var(--primary-strong)] hover:bg-[var(--primary-strong)] hover:text-white transition-colors duration-150"
                  >
                    See top bank loan options for {unit.type}
                  </button>
                </>
              )}
            </section>
          </div>
        )}

        {resolvedTab === 'offers' && (
          <div aria-live="polite" className="space-y-4">
            {risk.level === 'blocked' ? (
              <div className="space-y-3">
                <RiskFlags flags={risk.flags} level={risk.level} />
                <p className="rounded-[var(--radius-sm)] border border-[var(--danger)]/30 bg-[var(--danger-light)] p-3 text-sm text-[var(--danger)]">
                  Bank offers are hidden because of the blockers above.
                </p>
              </div>
            ) : !plan ? (
              <div className="flex flex-col items-start justify-between gap-3 rounded-[var(--radius)] border border-dashed border-[var(--border-strong)] bg-[var(--background)] p-5 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    Enter your income and age to unlock personalized bank offers
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    We rank top 3-5 bank offers for {unit.type} (<span className="font-mono">{formatINR(unit.price)}</span>) by full funding, project approval, and lowest 7-year cost.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => selectFinanceTab('eligibility')}
                  className="shrink-0 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[#AE2E00] transition-colors duration-150"
                >
                  Enter your finances
                </button>
              </div>
            ) : offers && (
              <section aria-labelledby="fin-bank-offers" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Landmark className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
                    <h3 id="fin-bank-offers" className="text-sm font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                      Top loan options for {unit.type}
                    </h3>
                    {offers.offers.length > 0 && (
                      <span className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
                        {offers.offers.length} {offers.offers.length === 1 ? 'bank' : 'banks'}
                      </span>
                    )}
                  </div>

                  {offers.offers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1.5" role="group" aria-label="Number of loan options to compare">
                        {offers.offers.length > 3 && (
                          <button
                            type="button"
                            onClick={() => setOfferLimit(3)}
                            aria-pressed={offerLimit === 3}
                            className={`rounded-[var(--radius-xs)] border px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
                              offerLimit === 3
                                ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            Top 3
                          </button>
                        )}
                        {offers.offers.length > 3 && (
                          <button
                            type="button"
                            onClick={() => setOfferLimit(5)}
                            aria-pressed={offerLimit === 5}
                            className={`rounded-[var(--radius-xs)] border px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
                              offerLimit === 5
                                ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            Top {Math.min(5, offers.offers.length)}
                          </button>
                        )}
                        {offers.offers.length > 5 && (
                          <button
                            type="button"
                            onClick={() => setOfferLimit('all')}
                            aria-pressed={offerLimit === 'all'}
                            className={`rounded-[var(--radius-xs)] border px-2.5 py-1 text-xs font-semibold transition-colors duration-150 ${
                              offerLimit === 'all'
                                ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            All ({offers.offers.length})
                          </button>
                        )}
                      </div>

                      {visibleOffers.length > 1 && (
                        <div className="hidden items-center gap-1 sm:flex">
                          <button
                            type="button"
                            onClick={() => stepOffer(-1)}
                            disabled={clampedOfferIndex <= 0}
                            aria-label="Previous loan option"
                            className="cursor-pointer rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-1 text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => stepOffer(1)}
                            disabled={clampedOfferIndex >= visibleOffers.length - 1}
                            aria-label="Next loan option"
                            className="cursor-pointer rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-1 text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {offers.offers.length === 0 ? (
                  <p className="text-sm text-[var(--text-secondary)]">
                    {productsFailed
                      ? 'Bank rates could not be loaded. Try again shortly.'
                      : 'No bank offers match your inputs yet.'}
                  </p>
                ) : (
                  <>
                    {/* Horizontal side-by-side comparison cards */}
                    <div
                      ref={offersScrollRef}
                      className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2"
                      aria-label="Horizontal comparison of top bank loan options"
                    >
                      {visibleOffers.map((o, idx) => {
                        const costDelta = o.totalCostOverHolding - bestCost
                        const isTopPick = idx === 0 && o.canFundFull
                        return (
                          <article
                            key={o.productId}
                            data-offer-index={idx}
                            className={`flex w-64 shrink-0 snap-start flex-col justify-between rounded-[var(--radius)] border p-3.5 ${
                              isTopPick
                                ? 'border-[var(--primary-strong)]/60 bg-[var(--surface)] shadow-[var(--shadow-sm)]'
                                : 'border-[var(--border)] bg-[var(--surface)]'
                            }`}
                          >
                            <div className="space-y-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <span
                                    className={`inline-block rounded-[var(--radius-xs)] px-2 py-0.5 text-[11px] font-semibold ${
                                      isTopPick
                                        ? 'bg-[var(--surface-dark)] text-white'
                                        : 'border border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)]'
                                    }`}
                                  >
                                    {isTopPick ? '#1 Best option' : `Option #${idx + 1}`}
                                  </span>
                                  <h4 className="mt-1.5 truncate text-sm font-bold text-[var(--text-primary)]">
                                    {o.bankName}
                                  </h4>
                                </div>
                                <div className="shrink-0 text-right">
                                  <p className="font-mono text-base font-semibold text-[var(--primary-strong)]">{o.ratePct}%</p>
                                  <p className="text-[11px] font-medium text-[var(--text-muted)]">
                                    p.a.
                                  </p>
                                </div>
                              </div>

                              <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2">
                                <p className="text-[11px] text-[var(--text-muted)]">Est. Monthly EMI</p>
                                <p className="font-mono text-lg font-semibold text-[var(--text-primary)]">
                                  {formatINR(o.emi)}
                                  <span className="font-sans text-xs font-medium text-[var(--text-muted)]">/mo</span>
                                </p>
                              </div>

                              <dl className="space-y-1.5 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <dt className="text-[var(--text-muted)]">Loan amount</dt>
                                  <dd className="font-mono font-semibold text-[var(--text-primary)]">{formatINR(o.loan)}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <dt className="text-[var(--text-muted)]">Fees (incl. GST)</dt>
                                  <dd className="font-mono font-medium text-[var(--text-primary)]">{formatINR(o.processingFee)}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-1.5">
                                  <dt className="text-[var(--text-muted)]">7-yr total cost</dt>
                                  <dd className="text-right font-mono font-semibold text-[var(--text-primary)]">
                                    {formatINR(o.totalCostOverHolding)}
                                    {idx > 0 && costDelta > 0 && (
                                      <span className="block text-[10px] font-medium text-[var(--text-muted)]">
                                        +{formatINR(costDelta)} vs #1
                                      </span>
                                    )}
                                  </dd>
                                </div>
                              </dl>

                              <div className="space-y-1 text-[11px]">
                                {o.approvedForProject === true && (
                                  <p className="inline-flex items-center gap-1 font-semibold text-[var(--success)]">
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    Approved for this project
                                  </p>
                                )}
                                {o.approvedForProject === false && (
                                  <p className="text-[var(--text-muted)]">Not listed as approved for this project</p>
                                )}
                                {!o.canFundFull && (
                                  <p className="font-semibold text-[var(--warning)]">
                                    Funds up to <span className="font-mono">{formatINR(o.maxLoan)}</span>
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2 text-[11px] text-[var(--text-muted)]">
                              <span className="font-mono">As of {o.rateAsOf}</span>
                              {o.sourceUrl && (
                                <a
                                  href={o.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 font-semibold text-[var(--primary-strong)] hover:underline"
                                >
                                  Source
                                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                </a>
                              )}
                            </div>
                          </article>
                        )
                      })}
                    </div>

                    {offerLimit !== 'all' && offers.offers.length > visibleOffers.length && (
                      <button
                        type="button"
                        onClick={() => setOfferLimit('all')}
                        className="text-xs font-semibold text-[var(--primary-strong)] hover:underline"
                      >
                        Show all {offers.offers.length} bank options
                      </button>
                    )}
                  </>
                )}

                {offers.skipped.length > 0 && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Not shown: {offers.skipped.map((s) => `${s.bankName} (${s.reason.toLowerCase()})`).join('; ')}.
                  </p>
                )}
                <p className="text-[11px] text-[var(--text-muted)]">
                  Indicative rates, last updated {products.length ? `${oldestRate} day(s) ago at the oldest` : 'recently'}. Your bank sets the final rate and fees.
                  {oldestRate > STALE_AFTER_DAYS && ' Some rates are older than 45 days, so confirm with the bank.'}
                </p>
              </section>
            )}

            {(project.bankApprovals ?? []).length > 0 && (
              <section className="space-y-2 border-t border-[var(--border)] pt-4">
                <h3 className="text-xs font-semibold text-[var(--text-muted)]">
                  Banks that approved this project
                </h3>
                <div className="flex flex-wrap gap-2">
                  {project.bankApprovals!.map((b) => (
                    <span
                      key={b.bankName}
                      className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-sm font-semibold text-[var(--text-primary)]"
                    >
                      {b.bankName}
                    </span>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {resolvedTab === 'carry' && (
          <div className="space-y-4">
            {!plan ? (
              <div className="flex flex-col items-start justify-between gap-3 rounded-[var(--radius)] border border-dashed border-[var(--border-strong)] bg-[var(--background)] p-5 sm:flex-row sm:items-center">
                <p className="text-sm text-[var(--text-secondary)]">
                  Enter your income, age, and current rent to estimate pre-EMI and delay carrying costs while {project.name} is being built.
                </p>
                <button
                  type="button"
                  onClick={() => selectFinanceTab('eligibility')}
                  className="shrink-0 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[#AE2E00] transition-colors duration-150"
                >
                  Enter your finances
                </button>
              </div>
            ) : !carry ? (
              <p className="text-sm text-[var(--text-secondary)]">
                Possession timeline data is not available yet for carrying-cost estimates.
              </p>
            ) : (
              <section className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 text-sm">
                <h3 className="border-b border-[var(--border)] pb-2 text-sm font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                  While the home is being built
                </h3>
                <p className="text-[var(--text-secondary)]">
                  About <span className="font-mono font-semibold text-[var(--text-primary)]">{carry.monthsToPossession}</span> months to possession ({carry.possessionSource === 'rera' ? 'RERA date' : 'builder date'}). You pay interest only on the part of the loan the bank has released,
                  starting near <span className="font-mono font-semibold text-[var(--text-primary)]">{formatINR(carry.preEmiNow)}</span> a month and rising to about <span className="font-mono font-semibold text-[var(--text-primary)]">{formatINR(carry.preEmiAtPossession)}</span>.
                </p>
                <p className="font-semibold text-[var(--text-primary)]">
                  Estimated carrying cost: <span className="font-mono">{formatINR(carry.totalCarry)}</span>
                  {carry.totalRent > 0 ? ` (includes ${formatINR(carry.totalRent)} rent)` : ''}
                </p>
                <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                  {carry.delayStress.map((d) => (
                    <li key={d.months}>If possession slips <span className="font-mono font-semibold">{d.months}</span> months: about <span className="font-mono font-semibold text-[var(--text-primary)]">{formatINR(d.extraCost)}</span> extra.</li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}

        {resolvedTab === 'what-if' && (
          <div className="space-y-4">
            {!plan || plan.eligibleLoan <= 0 ? (
              <div className="flex flex-col items-start justify-between gap-3 rounded-[var(--radius)] border border-dashed border-[var(--border-strong)] bg-[var(--background)] p-5 sm:flex-row sm:items-center">
                <p className="text-sm text-[var(--text-secondary)]">
                  Enter your income and age in Eligibility &amp; Plan to simulate interest rate hikes and extra monthly prepayments.
                </p>
                <button
                  type="button"
                  onClick={() => selectFinanceTab('eligibility')}
                  className="shrink-0 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[#AE2E00] transition-colors duration-150"
                >
                  Enter your finances
                </button>
              </div>
            ) : (
              <section className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 text-sm">
                <h3 className="border-b border-[var(--border)] pb-2 text-sm font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                  Rate shock &amp; prepayment for {unit.type}
                </h3>
                <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                  {[0.5, 1, 2].map((d) => {
                    const s = rateShock(plan, d)
                    return (
                      <li key={d}>
                        Rate up <span className="font-mono font-semibold">{d}%</span>: EMI becomes <span className="font-mono font-semibold text-[var(--text-primary)]">{formatINR(s.emi)}</span> (<span className="font-mono">+{formatINR(s.emiIncrease)}</span>).
                      </li>
                    )
                  })}
                </ul>
                <label className="block space-y-1 text-xs">
                  <span className="flex justify-between font-medium text-[var(--text-secondary)]">
                    <span>Extra prepayment per month</span>
                    <span className="font-mono font-semibold text-[var(--primary-strong)]">{formatINR(extraMonthly)}</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={50000}
                    step={1000}
                    value={extraMonthly}
                    onChange={(e) => setExtraMonthly(Number(e.target.value))}
                    className="w-full accent-[var(--primary-strong)]"
                  />
                </label>
                {prepay && (
                  <p className="font-semibold text-[var(--text-primary)]">
                    You finish <span className="font-mono">{Math.floor(prepay.monthsSaved / 12)} yrs {prepay.monthsSaved % 12} months</span> early and save about <span className="font-mono text-[var(--success)]">{formatINR(prepay.interestSaved)}</span> in interest.
                  </p>
                )}
              </section>
            )}
          </div>
        )}

        {resolvedTab === 'risk' && (
          <div className="space-y-4">
            <section aria-labelledby="fin-risk" className="space-y-2.5">
              <h3 id="fin-risk" className="text-sm font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                Project checks that affect your loan
              </h3>
              <RiskFlags flags={risk.flags} level={risk.level} />
            </section>
            {(project.bankApprovals ?? []).length > 0 && (
              <section className="space-y-2 border-t border-[var(--border)] pt-4">
                <h3 className="text-xs font-semibold text-[var(--text-muted)]">
                  Banks that approved this project
                </h3>
                <div className="flex flex-wrap gap-2">
                  {project.bankApprovals!.map((b) => (
                    <span
                      key={b.bankName}
                      className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-sm font-semibold text-[var(--text-primary)]"
                    >
                      {b.bankName}
                    </span>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {/* ── Prev / Next Finance Sub-section Bar ── */}
      <div className="-mx-5 flex items-center justify-between gap-2 border-y border-[var(--border)] bg-[var(--background)] px-5 py-2.5 sm:-mx-6 sm:px-6">
        {prevTab ? (
          <button
            type="button"
            onClick={() => selectFinanceTab(prevTab.id)}
            className="inline-flex min-w-0 items-center gap-1.5 rounded-[var(--radius-xs)] border border-transparent px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--border)] hover:bg-[var(--surface)] hover:text-[var(--primary-strong)]"
          >
            <ChevronLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{prevTab.label}</span>
          </button>
        ) : (
          <span className="w-16" />
        )}

        <span className="shrink-0 font-mono text-xs font-semibold text-[var(--text-muted)]">
          {activeIndex + 1} / {visibleFinanceTabs.length}
        </span>

        {nextTab ? (
          <button
            type="button"
            onClick={() => selectFinanceTab(nextTab.id)}
            className="inline-flex min-w-0 items-center gap-1.5 rounded-[var(--radius-xs)] border border-transparent px-3 py-1.5 text-xs font-semibold text-[var(--primary-strong)] transition-colors duration-150 hover:border-[var(--primary-strong)]/30 hover:bg-[var(--surface)]"
          >
            <span className="truncate">{nextTab.label}</span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </button>
        ) : (
          <span className="w-16" />
        )}
      </div>

      {/* ── Advisor CTA & Disclaimer ── */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 text-xs">
          <span className="text-[var(--text-secondary)]">
            Open full loan calculators with {unit.type} (<span className="font-mono font-semibold text-[var(--text-primary)]">{formatINR(unit.price)}</span>) prefilled:
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <Link href={`/loans/emi-calculator?price=${Math.round(unit.price)}`} className="font-semibold text-[var(--primary-strong)] hover:underline">
              EMI calculator
            </Link>
            <Link href={`/loans/compare?price=${Math.round(unit.price)}`} className="font-semibold text-[var(--primary-strong)] hover:underline">
              Bank compare
            </Link>
            <Link href={`/loans/affordability?price=${Math.round(unit.price)}`} className="font-semibold text-[var(--primary-strong)] hover:underline">
              Affordability
            </Link>
          </div>
        </div>
        <button
          type="button"
          onClick={openAdvisor}
          className="w-full rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AE2E00]"
        >
          Talk to a loan advisor about {unit.type}
        </button>
        <p className="text-[11px] leading-snug text-[var(--text-muted)]">
          Estimates only. They use standard Maharashtra rates and general bank rules, not a bank sanction. Confirm everything with your bank and builder.
        </p>
      </div>
    </div>
  )
}
