'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import Stat from '@/components/ui/Stat'
import { calculateEMI, calculateTotalInterest, formatINR } from '@/lib/finance-calculations'
import { affordability, COST_DEFAULTS, ltvForPrice } from '@/lib/cost-of-ownership'

type TabKey = 'budget' | 'emi' | 'tco'

export function ConsultingCalculators() {
  const [tab, setTab] = useState<TabKey>('budget')

  // Budget & Readiness inputs
  const [monthlyIncome, setMonthlyIncome] = useState(250_000)
  const [existingEmis, setExistingEmis] = useState(15_000)
  const [downPayment, setDownPayment] = useState(3_000_000)
  const [ratePct, setRatePct] = useState(8.75)
  const [tenureYears, setTenureYears] = useState(20)

  // TCO inputs
  const [propertyPrice, setPropertyPrice] = useState(11_600_000)
  const [carpetSqft, setCarpetSqft] = useState(1100)
  const [readyWithOc, setReadyWithOc] = useState(false)

  const budgetMetrics = useMemo(() => {
    const safeEmiBudget = Math.max(0, monthlyIncome * COST_DEFAULTS.foirComfortable - existingEmis)
    const r = ratePct / 12 / 100
    const n = tenureYears * 12
    const maxLoan =
      r > 0 && n > 0
        ? Math.round(safeEmiBudget * ((Math.pow(1 + r, n) - 1) / (r * Math.pow(1 + r, n))))
        : Math.round(safeEmiBudget * n)
    const realisticAllIn = maxLoan + downPayment
    const estBasePrice = Math.round(realisticAllIn / 1.12)
    const monthlyEmi = calculateEMI(maxLoan, ratePct, n)
    const foir = affordability(monthlyIncome, existingEmis, monthlyEmi)
    const readiness: 'green' | 'amber' | 'red' =
      !foir || realisticAllIn < 3_500_000
        ? 'red'
        : foir.status === 'comfortable' && downPayment >= estBasePrice * 0.2
          ? 'green'
          : foir.status === 'risky'
            ? 'red'
            : 'amber'
    return { maxLoan, realisticAllIn, estBasePrice, monthlyEmi, foir, readiness }
  }, [monthlyIncome, existingEmis, downPayment, ratePct, tenureYears])

  const emiMetrics = useMemo(() => {
    const ltv = ltvForPrice(propertyPrice)
    const loan = Math.round(propertyPrice * ltv)
    const baseEmi = calculateEMI(loan, ratePct, tenureYears * 12)
    const stressEmi = calculateEMI(loan, ratePct + 1.5, tenureYears * 12)
    const totalInterest = calculateTotalInterest(loan, ratePct, tenureYears * 12)
    return { ltv, loan, baseEmi, stressEmi, totalInterest }
  }, [propertyPrice, ratePct, tenureYears])

  const tcoMetrics = useMemo(() => {
    const stampDuty = Math.round((propertyPrice * COST_DEFAULTS.stampDutyPct) / 100)
    const registration = Math.min(
      Math.round((propertyPrice * COST_DEFAULTS.registrationPct) / 100),
      COST_DEFAULTS.registrationCap,
    )
    const gstPct = readyWithOc
      ? 0
      : propertyPrice <= COST_DEFAULTS.affordablePriceCap && carpetSqft <= COST_DEFAULTS.affordableCarpetCapSqft
        ? COST_DEFAULTS.gstAffordablePct
        : COST_DEFAULTS.gstStandardPct
    const gst = Math.round((propertyPrice * gstPct) / 100)
    const legal = Math.round((propertyPrice * COST_DEFAULTS.legalAndOtherPct) / 100)
    const maintenanceUpfront = Math.round(
      carpetSqft * COST_DEFAULTS.maintenanceFallbackPerSqft * COST_DEFAULTS.maintenanceMonthsUpfront,
    )
    const allIn = propertyPrice + stampDuty + registration + gst + legal + maintenanceUpfront
    return { stampDuty, registration, gstPct, gst, legal, maintenanceUpfront, allIn }
  }, [propertyPrice, carpetSqft, readyWithOc])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Consulting calculators">
        {[
          { id: 'budget' as const, label: 'Budget Readiness' },
          { id: 'emi' as const, label: 'EMI Stress-Test' },
          { id: 'tco' as const, label: 'Total Cost of Ownership' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`min-h-11 rounded-[var(--radius-sm)] border px-4 text-sm font-bold transition-colors ${
              tab === item.id
                ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'budget' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card padding="lg" className="space-y-5 lg:col-span-6">
            <h2 className="text-xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
              Your household numbers
            </h2>
            <label className="block text-sm font-semibold text-[var(--text-secondary)]">
              Net monthly household income ({formatINR(monthlyIncome)})
              <input
                type="range"
                min={50_000}
                max={1_000_000}
                step={10_000}
                value={monthlyIncome}
                onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                className="mt-2 w-full"
              />
            </label>
            <label className="block text-sm font-semibold text-[var(--text-secondary)]">
              Existing monthly EMIs ({formatINR(existingEmis)})
              <input
                type="range"
                min={0}
                max={300_000}
                step={5_000}
                value={existingEmis}
                onChange={(e) => setExistingEmis(Number(e.target.value))}
                className="mt-2 w-full"
              />
            </label>
            <label className="block text-sm font-semibold text-[var(--text-secondary)]">
              Available own contribution / down payment ({formatINR(downPayment)})
              <input
                type="range"
                min={500_000}
                max={20_000_000}
                step={100_000}
                value={downPayment}
                onChange={(e) => setDownPayment(Number(e.target.value))}
                className="mt-2 w-full"
              />
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Interest rate (%)
                <input
                  type="number"
                  step={0.1}
                  min={6}
                  max={14}
                  value={ratePct}
                  onChange={(e) => setRatePct(Number(e.target.value) || 8.75)}
                  className="mt-1.5 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Tenure (years)
                <input
                  type="number"
                  min={5}
                  max={30}
                  value={tenureYears}
                  onChange={(e) => setTenureYears(Number(e.target.value) || 20)}
                  className="mt-1.5 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>
          </Card>

          <Card padding="lg" className="flex flex-col justify-between gap-6 lg:col-span-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Realistic all-in budget
                </span>
                <Badge
                  tone={
                    budgetMetrics.readiness === 'green'
                      ? 'success'
                      : budgetMetrics.readiness === 'amber'
                        ? 'warning'
                        : 'danger'
                  }
                >
                  {budgetMetrics.readiness === 'green'
                    ? 'Ready to shortlist'
                    : budgetMetrics.readiness === 'amber'
                      ? 'Stretch — build buffer'
                      : 'Review budget first'}
                </Badge>
              </div>
              <p
                className="text-4xl font-extrabold text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {formatINR(budgetMetrics.realisticAllIn)}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Safe loan ceiling" value={formatINR(budgetMetrics.maxLoan)} />
                <Stat label="Estimated EMI" value={`${formatINR(budgetMetrics.monthlyEmi)}/mo`} />
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Targets a comfortable 30% FOIR ceiling (total EMIs to net income). Estimate only, not financial or tax advice.
              </p>
            </div>
            <Link
              href="/start"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary)] px-5 text-sm font-bold text-white hover:opacity-90"
            >
              <span>Use this in my decision profile</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Card>
        </div>
      )}

      {tab === 'emi' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card padding="lg" className="space-y-5 lg:col-span-6">
            <h2 className="text-xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
              Loan parameters
            </h2>
            <label className="block text-sm font-semibold text-[var(--text-secondary)]">
              Property base price ({formatINR(propertyPrice)})
              <input
                type="range"
                min={3_000_000}
                max={40_000_000}
                step={200_000}
                value={propertyPrice}
                onChange={(e) => setPropertyPrice(Number(e.target.value))}
                className="mt-2 w-full"
              />
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Base rate (%)
                <input
                  type="number"
                  step={0.1}
                  min={6}
                  max={14}
                  value={ratePct}
                  onChange={(e) => setRatePct(Number(e.target.value) || 8.75)}
                  className="mt-1.5 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Tenure (years)
                <input
                  type="number"
                  min={5}
                  max={30}
                  value={tenureYears}
                  onChange={(e) => setTenureYears(Number(e.target.value) || 20)}
                  className="mt-1.5 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm"
                />
              </label>
            </div>
          </Card>

          <Card padding="lg" className="space-y-4 lg:col-span-6">
            <div className="grid grid-cols-2 gap-3">
              <Stat label={`Loan (${Math.round(emiMetrics.ltv * 100)}% LTV)`} value={formatINR(emiMetrics.loan)} />
              <Stat label="Base monthly EMI" value={formatINR(emiMetrics.baseEmi)} tone="primary" />
              <Stat
                label="Stress-tested (+1.5%)"
                value={formatINR(emiMetrics.stressEmi)}
                subtext={`+${formatINR(emiMetrics.stressEmi - emiMetrics.baseEmi)} / mo`}
                tone="warning"
              />
              <Stat label="Total interest (base)" value={formatINR(emiMetrics.totalInterest)} />
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Uses RBI loan-to-value slabs. Rates vary by lender and credit profile. Estimate only, not financial or tax advice.
            </p>
          </Card>
        </div>
      )}

      {tab === 'tco' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card padding="lg" className="space-y-5 lg:col-span-6">
            <h2 className="text-xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>
              Pune total cost breakdown
            </h2>
            <label className="block text-sm font-semibold text-[var(--text-secondary)]">
              Agreement value ({formatINR(propertyPrice)})
              <input
                type="range"
                min={3_000_000}
                max={40_000_000}
                step={200_000}
                value={propertyPrice}
                onChange={(e) => setPropertyPrice(Number(e.target.value))}
                className="mt-2 w-full"
              />
            </label>
            <label className="block text-sm font-semibold text-[var(--text-secondary)]">
              RERA carpet area ({carpetSqft} sq ft)
              <input
                type="range"
                min={400}
                max={3500}
                step={50}
                value={carpetSqft}
                onChange={(e) => setCarpetSqft(Number(e.target.value))}
                className="mt-2 w-full"
              />
            </label>
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={readyWithOc}
                onChange={(e) => setReadyWithOc(e.target.checked)}
                className="h-4 w-4"
              />
              <span>Ready to move with Occupancy Certificate (0% GST)</span>
            </label>
          </Card>

          <Card padding="lg" className="space-y-4 lg:col-span-6">
            <dl className="divide-y divide-[var(--border)] text-sm">
              {[
                { label: 'Base agreement price', value: formatINR(propertyPrice) },
                { label: `Stamp duty (${COST_DEFAULTS.stampDutyPct}% Pune est.)`, value: formatINR(tcoMetrics.stampDuty) },
                { label: 'Registration (capped at ₹30,000)', value: formatINR(tcoMetrics.registration) },
                { label: `GST (${tcoMetrics.gstPct}%)`, value: formatINR(tcoMetrics.gst) },
                { label: 'Legal & documentation (0.5% est.)', value: formatINR(tcoMetrics.legal) },
                { label: 'Upfront maintenance (12 mo est.)', value: formatINR(tcoMetrics.maintenanceUpfront) },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between py-2.5">
                  <dt className="text-[var(--text-secondary)]">{row.label}</dt>
                  <dd className="font-bold text-[var(--text-primary)]">{row.value}</dd>
                </div>
              ))}
              <div className="flex items-center justify-between pt-3 text-base">
                <dt className="font-bold text-[var(--text-primary)]">Estimated all-in outlay</dt>
                <dd
                  className="text-xl font-extrabold text-[var(--primary)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {formatINR(tcoMetrics.allIn)}
                </dd>
              </div>
            </dl>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Defaults reflect Maharashtra / Pune estimates and may change with IGR or GST rules. Estimate only, not legal or tax advice.
            </p>
          </Card>
        </div>
      )}
    </div>
  )
}

export default ConsultingCalculators
