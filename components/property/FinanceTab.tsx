'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  Landmark,
} from 'lucide-react'
import type { Project } from '@/types/project'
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
import FinanceProfileForm from '@/components/finance/FinanceProfileForm'
import RiskFlags from '@/components/property/RiskFlags'

const VERDICT: Record<FundingVerdict, { title: string; cls: string }> = {
  ready: { title: 'This fits your finances comfortably.', cls: 'border-green-200 bg-green-50 text-green-800' },
  tight: { title: 'Affordable, but your budget will be tight.', cls: 'border-amber-200 bg-amber-50 text-amber-800' },
  short: { title: 'You are short on upfront cash for this home.', cls: 'border-red-200 bg-red-50 text-red-800' },
  not_eligible: { title: 'A home loan looks unlikely with these inputs.', cls: 'border-red-200 bg-red-50 text-red-800' },
}
const BINDING = {
  ltv: 'The loan is capped at the regulatory share of the price.',
  income: 'Your income limits the loan amount, not the price.',
  tenure: 'No loan tenure is available for your age.',
} as const
const STALE_AFTER_DAYS = 45

type OfferLimit = 3 | 5 | 'all'

export default function FinanceTab({ project }: { project: Project }) {
  const { finance, update, ready } = useFinanceProfile()
  const [unitId, setUnitId] = useState(project.unitConfigs[0]?.id ?? '')
  const [extraMonthly, setExtraMonthly] = useState(0)
  const [products, setProducts] = useState<BankProduct[]>([])
  const [productsFailed, setProductsFailed] = useState(false)
  const [showOffers, setShowOffers] = useState(true)
  const [offerLimit, setOfferLimit] = useState<OfferLimit>(5)
  const offersScrollRef = useRef<HTMLDivElement>(null)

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

  if (!unit) return <p className="text-sm italic text-[var(--text-muted)]">Pricing is not available for this project yet.</p>

  const openAdvisor = () =>
    window.dispatchEvent(new CustomEvent('open-qualification-sheet', { detail: { unitConfig: unit, source: 'finance_tab' } }))

  const visibleOffers = offers
    ? offerLimit === 'all'
      ? offers.offers
      : offers.offers.slice(0, offerLimit)
    : []
  const bestCost = offers?.offers[0]?.totalCostOverHolding ?? 0

  const scrollOffersBy = (delta: number) => {
    offersScrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' })
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="fin-risk" className="space-y-2">
        <h3 id="fin-risk" className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]">
          Project checks that affect your loan
        </h3>
        <RiskFlags flags={risk.flags} level={risk.level} />
      </section>

      <section className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-white p-4">
        <h3 className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]">Your finances</h3>
        {project.unitConfigs.length > 1 && (
          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--text-primary)]">Home type</span>
            <select
              value={unit.id}
              onChange={(e) => setUnitId(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              {project.unitConfigs.map((u) => (
                <option key={u.id} value={u.id}>{u.type} - {formatINR(u.price)}</option>
              ))}
            </select>
          </label>
        )}
        <FinanceProfileForm finance={finance} onChange={update} showRent={project.constructionStatus !== 'ready_to_move'} />
      </section>

      {!plan && (
        <p className="text-sm text-[var(--text-secondary)]">
          Enter your income and age to see what you can borrow and what this home really costs you.
        </p>
      )}

      {plan && (
        <section aria-live="polite" className="space-y-3">
          <div className={`rounded-lg border p-4 ${VERDICT[plan.verdict].cls}`}>
            <p className="font-bold">{VERDICT[plan.verdict].title}</p>
            <p className="mt-1 text-xs">{BINDING[plan.bindingLimit]}</p>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-[var(--surface-raised)] p-3">
              <dt className="text-xs text-[var(--text-muted)]">Loan you can get</dt>
              <dd className="font-bold text-[var(--text-primary)]">{formatINR(plan.eligibleLoan)}</dd>
            </div>
            <div className="rounded-lg bg-[var(--surface-raised)] p-3">
              <dt className="text-xs text-[var(--text-muted)]">Monthly EMI</dt>
              <dd className="font-bold text-[var(--text-primary)]">{formatINR(plan.emi)}</dd>
            </div>
            <div className="rounded-lg bg-[var(--surface-raised)] p-3">
              <dt className="text-xs text-[var(--text-muted)]">Cash needed from you</dt>
              <dd className="font-bold text-[var(--text-primary)]">{formatINR(Math.max(0, plan.cashNeeded))}</dd>
            </div>
            <div className="rounded-lg bg-[var(--surface-raised)] p-3">
              <dt className="text-xs text-[var(--text-muted)]">
                {plan.surplus >= 0 ? 'Savings left over' : 'Savings shortfall'}
              </dt>
              <dd className="font-bold text-[var(--text-primary)]">{formatINR(Math.abs(plan.surplus))}</dd>
            </div>
          </dl>
          {plan.emiToIncome != null && (
            <p className="text-xs text-[var(--text-secondary)]">
              All EMIs would be {Math.round(plan.emiToIncome * 100)}% of your income.
            </p>
          )}
        </section>
      )}

      {plan && carry && (
        <section className="space-y-2 rounded-[var(--radius)] border border-[var(--border)] bg-white p-4 text-sm">
          <h3 className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]">
            While the home is being built
          </h3>
          <p className="text-[var(--text-secondary)]">
            About {carry.monthsToPossession} months to possession ({carry.possessionSource === 'rera' ? 'RERA date' : 'builder date'}). You pay interest only on the part of the loan the bank has released,
            starting near {formatINR(carry.preEmiNow)} a month and rising to about {formatINR(carry.preEmiAtPossession)}.
          </p>
          <p className="font-semibold text-[var(--text-primary)]">
            Estimated carrying cost: {formatINR(carry.totalCarry)}
            {carry.totalRent > 0 ? ` (includes ${formatINR(carry.totalRent)} rent)` : ''}
          </p>
          <ul className="space-y-0.5 text-xs text-[var(--text-secondary)]">
            {carry.delayStress.map((d) => (
              <li key={d.months}>If possession slips {d.months} months: about {formatINR(d.extraCost)} extra.</li>
            ))}
          </ul>
        </section>
      )}

      {plan && risk.level === 'blocked' && (
        <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          Bank offers are hidden because of the blockers above.
        </p>
      )}

      {offers && (
        <section
          aria-labelledby="fin-bank-offers"
          className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-white p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
              <h3 id="fin-bank-offers" className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]">
                Top loan options for this home
              </h3>
              {offers.offers.length > 0 && (
                <span className="rounded-full bg-[var(--surface-raised)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                  {offers.offers.length} {offers.offers.length === 1 ? 'bank' : 'banks'}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowOffers((prev) => !prev)}
              aria-expanded={showOffers}
              aria-controls="fin-loan-options-panel"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-1 text-xs font-bold text-[var(--text-primary)] transition-colors hover:border-[var(--primary)]/40 hover:text-[var(--primary)]"
            >
              {showOffers ? 'Hide loan options' : 'Compare top loan options'}
              {showOffers ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {showOffers && (
            <div id="fin-loan-options-panel" aria-live="polite" className="space-y-3">
              {offers.offers.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  {productsFailed
                    ? 'Bank rates could not be loaded. Try again shortly.'
                    : 'No bank offers match your inputs yet.'}
                </p>
              ) : (
                <>
                  {/* Top 3 / Top 5 / All selector + desktop horizontal scroll controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5" role="group" aria-label="Number of loan options to compare">
                      {offers.offers.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setOfferLimit(3)}
                          aria-pressed={offerLimit === 3}
                          className={`rounded-full px-2.5 py-1 text-xs font-bold transition-colors ${
                            offerLimit === 3
                              ? 'bg-[var(--primary)] text-white'
                              : 'bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
                          className={`rounded-full px-2.5 py-1 text-xs font-bold transition-colors ${
                            offerLimit === 5
                              ? 'bg-[var(--primary)] text-white'
                              : 'bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
                          className={`rounded-full px-2.5 py-1 text-xs font-bold transition-colors ${
                            offerLimit === 'all'
                              ? 'bg-[var(--primary)] text-white'
                              : 'bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
                          onClick={() => scrollOffersBy(-280)}
                          aria-label="Scroll loan options left"
                          className="rounded-full border border-[var(--border)] bg-white p-1 text-[var(--text-secondary)] hover:border-[var(--primary)]/40 hover:text-[var(--primary)]"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => scrollOffersBy(280)}
                          aria-label="Scroll loan options right"
                          className="rounded-full border border-[var(--border)] bg-white p-1 text-[var(--text-secondary)] hover:border-[var(--primary)]/40 hover:text-[var(--primary)]"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Horizontal side-by-side comparison cards (contained scroll — no page overflow) */}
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
                          className={`flex w-64 shrink-0 snap-start flex-col justify-between rounded-xl border p-3.5 ${
                            isTopPick
                              ? 'border-[var(--primary)]/50 bg-[var(--primary-light)]/30 shadow-sm'
                              : 'border-[var(--border)] bg-[var(--surface-raised)]/50'
                          }`}
                        >
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <span
                                  className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                                    isTopPick
                                      ? 'bg-[var(--primary)] text-white'
                                      : 'bg-white text-[var(--text-secondary)] border border-[var(--border)]'
                                  }`}
                                >
                                  {isTopPick ? '#1 Best option' : `Option #${idx + 1}`}
                                </span>
                                <h4 className="mt-1.5 truncate text-sm font-black text-[var(--text-primary)]">
                                  {o.bankName}
                                </h4>
                              </div>
                              <div className="shrink-0 text-right">
                                <p className="text-base font-black text-[var(--primary)]">{o.ratePct}%</p>
                                <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                                  p.a.
                                </p>
                              </div>
                            </div>

                            <div className="rounded-lg border border-[var(--border)] bg-white px-3 py-2">
                              <p className="text-[11px] text-[var(--text-muted)]">Est. Monthly EMI</p>
                              <p className="text-lg font-black text-[var(--text-primary)]">
                                {formatINR(o.emi)}
                                <span className="text-xs font-semibold text-[var(--text-muted)]">/mo</span>
                              </p>
                            </div>

                            <dl className="space-y-1.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <dt className="text-[var(--text-muted)]">Loan amount</dt>
                                <dd className="font-bold text-[var(--text-primary)]">{formatINR(o.loan)}</dd>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <dt className="text-[var(--text-muted)]">Fees (incl. GST)</dt>
                                <dd className="font-semibold text-[var(--text-primary)]">{formatINR(o.processingFee)}</dd>
                              </div>
                              <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-1.5">
                                <dt className="text-[var(--text-muted)]">7-yr total cost</dt>
                                <dd className="text-right font-bold text-[var(--text-primary)]">
                                  {formatINR(o.totalCostOverHolding)}
                                  {idx > 0 && costDelta > 0 && (
                                    <span className="block text-[10px] font-semibold text-[var(--text-muted)]">
                                      +{formatINR(costDelta)} vs #1
                                    </span>
                                  )}
                                </dd>
                              </div>
                            </dl>

                            <div className="space-y-1 text-[11px]">
                              {o.approvedForProject === true && (
                                <p className="inline-flex items-center gap-1 font-semibold text-green-700">
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  Approved for this project
                                </p>
                              )}
                              {o.approvedForProject === false && (
                                <p className="text-[var(--text-muted)]">Not listed as approved for this project</p>
                              )}
                              {!o.canFundFull && (
                                <p className="font-semibold text-amber-700">
                                  Funds up to {formatINR(o.maxLoan)}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2 text-[11px] text-[var(--text-muted)]">
                            <span>As of {o.rateAsOf}</span>
                            {o.sourceUrl && (
                              <a
                                href={o.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 font-semibold text-[var(--primary)] hover:underline"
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
                      className="text-xs font-bold text-[var(--primary)] hover:underline"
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
            </div>
          )}
        </section>
      )}

      {plan && plan.eligibleLoan > 0 && (
        <section className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-white p-4 text-sm">
          <h3 className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]">What if</h3>
          <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
            {[0.5, 1, 2].map((d) => {
              const s = rateShock(plan, d)
              return (
                <li key={d}>
                  Rate up {d}%: EMI becomes {formatINR(s.emi)} (+{formatINR(s.emiIncrease)}).
                </li>
              )
            })}
          </ul>
          <label className="block space-y-1 text-xs">
            <span className="flex justify-between font-medium text-[var(--text-secondary)]">
              <span>Extra prepayment per month</span>
              <span className="font-bold text-[var(--text-primary)]">{formatINR(extraMonthly)}</span>
            </span>
            <input
              type="range"
              min={0}
              max={50000}
              step={1000}
              value={extraMonthly}
              onChange={(e) => setExtraMonthly(Number(e.target.value))}
              className="w-full accent-[var(--primary)]"
            />
          </label>
          {prepay && (
            <p className="font-semibold text-[var(--text-primary)]">
              You finish {Math.floor(prepay.monthsSaved / 12)} yrs {prepay.monthsSaved % 12} months early and save about {formatINR(prepay.interestSaved)} in interest.
            </p>
          )}
        </section>
      )}

      {(project.bankApprovals ?? []).length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]">
            Banks that approved this project
          </h3>
          <div className="flex flex-wrap gap-2">
            {project.bankApprovals!.map((b) => (
              <span
                key={b.bankName}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-1.5 text-sm font-semibold text-[var(--text-primary)]"
              >
                {b.bankName}
              </span>
            ))}
          </div>
        </section>
      )}

      <button
        type="button"
        onClick={openAdvisor}
        className="w-full rounded-lg bg-[var(--primary)] px-4 py-3 text-sm font-bold text-white transition-opacity hover:opacity-95"
      >
        Talk to a loan advisor about this home
      </button>
      <p className="text-[11px] leading-snug text-[var(--text-muted)]">
        Estimates only. They use standard Maharashtra rates and general bank rules, not a bank sanction. Confirm everything with your bank and builder.
      </p>
    </div>
  )
}
