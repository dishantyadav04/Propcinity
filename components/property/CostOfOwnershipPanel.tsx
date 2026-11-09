'use client'

import { useEffect, useMemo, useState } from 'react'
import type { Project, UnitConfig } from '@/types/project'
import { computeCost, affordability } from '@/lib/cost-of-ownership'
import { formatINR } from '@/lib/finance-calculations'
import { storage, STORAGE_KEYS } from '@/lib/storage'

type Saved = { income?: string; existing?: string; ratePct?: number; tenure?: number }

const STATUS_STYLE = {
  comfortable: 'bg-green-50 text-green-800 border-green-200',
  stretch: 'bg-amber-50 text-amber-800 border-amber-200',
  risky: 'bg-red-50 text-red-800 border-red-200',
} as const

const STATUS_TEXT = {
  comfortable: 'Comfortable: this EMI fits well within your income.',
  stretch: 'A stretch: most banks would approve, but your budget will be tight.',
  risky: 'Risky: the loan may be reduced or declined, and repayment would be hard.',
} as const

export default function CostOfOwnershipPanel({ project, unit }: { project: Project; unit: UnitConfig }) {
  const [ratePct, setRatePct] = useState(8.5)
  const [tenure, setTenure] = useState(20)
  const [income, setIncome] = useState('')
  const [existing, setExisting] = useState('')
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    const s = storage.get<Saved>(STORAGE_KEYS.FINANCE, {})
    if (s.ratePct) setRatePct(s.ratePct)
    if (s.tenure) setTenure(s.tenure)
    if (s.income) setIncome(s.income)
    if (s.existing) setExisting(s.existing)
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (hydrated) storage.set(STORAGE_KEYS.FINANCE, { income, existing, ratePct, tenure } satisfies Saved)
  }, [hydrated, income, existing, ratePct, tenure])

  const cost = useMemo(() => computeCost(project, unit, { ratePct, tenureYears: tenure }), [project, unit, ratePct, tenure])
  const aff = affordability(Number(income) || 0, Number(existing) || 0, cost.monthlyEmi)

  const rows: [string, number, boolean?][] = [
    ['Base price', cost.price],
    ...(cost.parking > 0 ? [['Parking', cost.parking] as [string, number]] : []),
    [`GST (${cost.gstPct}%)`, cost.gst],
    ['Stamp duty & taxes', cost.stampDuty],
    ['Registration', cost.registration],
    ['Legal & other', cost.legalAndOther],
    ['Maintenance, 12 months upfront', cost.maintenanceUpfront, cost.maintenanceIsEstimate],
  ]

  return (
    <div className="rounded-[var(--radius)] border border-[var(--border)] bg-white p-4 space-y-4">
      <h4 className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]">Total cost of ownership</h4>

      <dl className="space-y-1.5 text-sm">
        {rows.map(([label, value, estimate]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="text-[var(--text-secondary)]">{label}{estimate ? ' (estimate)' : ''}</dt>
            <dd className="font-semibold text-[var(--text-primary)]">{formatINR(value)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-[var(--border)] pt-2 text-base">
          <dt className="font-bold">All-in cost</dt>
          <dd className="font-black">{formatINR(cost.allIn)}</dd>
        </div>
      </dl>

      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-lg bg-[var(--surface-raised)] p-3">
          <div className="text-xs text-[var(--text-muted)]">Home loan ({Math.round(cost.ltv * 100)}% of price)</div>
          <div className="font-bold">{formatINR(cost.loan)}</div>
        </div>
        <div className="rounded-lg bg-[var(--surface-raised)] p-3">
          <div className="text-xs text-[var(--text-muted)]">You pay from savings</div>
          <div className="font-bold">{formatINR(cost.ownContribution)}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <label className="space-y-1">
          <span className="flex justify-between"><span>Interest rate</span><span>{ratePct}%</span></span>
          <input type="range" min={6} max={13} step={0.1} value={ratePct}
            onChange={(e) => setRatePct(Number(e.target.value))} className="w-full" />
        </label>
        <label className="space-y-1">
          <span className="flex justify-between"><span>Tenure</span><span>{tenure} yrs</span></span>
          <input type="range" min={5} max={30} step={1} value={tenure}
            onChange={(e) => setTenure(Number(e.target.value))} className="w-full" />
        </label>
      </div>

      <div className="text-center">
        <div className="text-xs text-[var(--text-muted)]">Monthly EMI</div>
        <div className="text-2xl font-black text-[var(--primary)]">{formatINR(cost.monthlyEmi)}/mo</div>
      </div>

      <div className="space-y-2 border-t border-[var(--border)] pt-3">
        <p className="text-xs font-bold">Can I afford this?</p>
        <div className="grid grid-cols-2 gap-2">
          <input inputMode="numeric" placeholder="Monthly income (₹)" value={income}
            onChange={(e) => setIncome(e.target.value.replace(/\D/g, ''))}
            aria-label="Monthly household income in rupees"
            className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm" />
          <input inputMode="numeric" placeholder="Existing EMIs (₹/mo)" value={existing}
            onChange={(e) => setExisting(e.target.value.replace(/\D/g, ''))}
            aria-label="Existing monthly loan payments in rupees"
            className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm" />
        </div>
        <p className="text-[11px] text-[var(--text-muted)]">Stays on this device. Never sent to our servers.</p>
        {aff && (
          <div role="status" aria-live="polite" className={`rounded-lg border p-3 text-sm ${STATUS_STYLE[aff.status]}`}>
            <p className="font-semibold">{STATUS_TEXT[aff.status]}</p>
            <p className="mt-1 text-xs">
              EMIs would be {Math.round(aff.ratio * 100)}% of income.
              {aff.status !== 'comfortable' && ` A comfortable level needs about ${formatINR(aff.incomeForComfort)}/month.`}
            </p>
          </div>
        )}
      </div>

      <p className="text-[11px] leading-snug text-[var(--text-muted)]">
        Estimates using standard Maharashtra rates. Final amounts depend on your builder, bank and registered documents; confirm before paying.
      </p>
    </div>
  )
}
