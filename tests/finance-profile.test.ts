import { describe, expect, it } from 'vitest'
import { DEFAULT_FINANCE, isFinanceReady, normalizeFinance } from '@/lib/finance-profile'
import { buildFinanceSnapshot } from '@/lib/finance-snapshot'
import type { FundingPlan } from '@/lib/finance-engine'

describe('normalizeFinance', () => {
  it('returns defaults for junk', () => {
    expect(normalizeFinance(null)).toEqual(DEFAULT_FINANCE)
    expect(normalizeFinance('x')).toEqual(DEFAULT_FINANCE)
  })
  it('upgrades the legacy CostOfOwnershipPanel shape', () => {
    const f = normalizeFinance({ income: '150000', existing: '12000', ratePct: 9, tenure: 25 })
    expect(f).toMatchObject({ v: 2, monthlyIncome: 150000, existingEmis: 12000, ratePct: 9, tenureYears: 25 })
  })
  it('clamps and rejects bad enums', () => {
    const f = normalizeFinance({ monthlyIncome: -5, age: 500, ratePct: 99, tenureYears: 99, employment: 'x', creditBand: 'y' })
    expect(f).toMatchObject({ monthlyIncome: 0, age: 100, ratePct: 25, tenureYears: 30, employment: 'salaried', creditBand: 'unknown' })
  })
  it('isFinanceReady needs income and a plausible age', () => {
    expect(isFinanceReady(normalizeFinance({ monthlyIncome: 100000, age: 30 }))).toBe(true)
    expect(isFinanceReady(normalizeFinance({ monthlyIncome: 100000 }))).toBe(false)
    expect(isFinanceReady(normalizeFinance({ age: 30 }))).toBe(false)
  })
})

describe('buildFinanceSnapshot', () => {
  const plan = { verdict: 'tight', eligibleLoan: 4_849_999, cashNeeded: 2_130_000, emiToIncome: 0.41, ratePct: 8.5, tenureMonths: 240 } as unknown as FundingPlan
  it('rounds to lakhs, bands the ratio, and omits exact income', () => {
    const s = buildFinanceSnapshot(plan, { monthlyIncome: 123456, existingEmis: 7777, age: 30, employment: 'salaried', savings: 999999, creditBand: 'good' }, new Date('2026-12-13T00:00:00Z'))
    expect(s).toMatchObject({ eligibleLoan: 4_800_000, cashNeeded: 2_100_000, emiToIncomeBand: '30-45%', tenureYears: 20 })
    expect(JSON.stringify(s)).not.toMatch(/123456|7777|999999/)
  })
})
