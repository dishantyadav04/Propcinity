import { describe, expect, it } from 'vitest'
import type { Project, UnitConfig } from '@/types/project'
import { DEFAULT_FINANCE, type StoredFinance } from '@/lib/finance-profile'
import { financeRowsFor, lowestPricedUnit } from '@/lib/compare-finance'

const unit = (o: Partial<UnitConfig> = {}): UnitConfig => ({
  id: 'u1',
  type: '2BHK',
  area: 800,
  price: 6_000_000,
  priceIsPlus: false,
  pricePerSqFt: 7500,
  parking: 0,
  ...o,
})

const project = (o: Partial<Project> = {}): Project => ({
  id: 'p1',
  slug: 'p1',
  name: 'Project A',
  builderName: 'Builder',
  location: 'Baner',
  city: 'Pune',
  lat: 0,
  lng: 0,
  tagline: '',
  description: '',
  reraStatus: 'registered',
  reraId: 'P1',
  possessionDate: '2028-06-30',
  unitConfigs: [unit()],
  pros: [],
  cons: [],
  amenities: [],
  images: [],
  constructionStatus: 'under_construction',
  constructionPercent: 30,
  litigation: false,
  commencementCertificate: true,
  bankApprovals: [{ bankName: 'Demo Bank' }],
  isPublished: true,
  ...o,
})

const readyFinance = (o: Partial<StoredFinance> = {}): StoredFinance => ({
  ...DEFAULT_FINANCE,
  monthlyIncome: 250_000,
  age: 32,
  savings: 3_000_000,
  creditBand: 'good',
  ...o,
})

describe('lowestPricedUnit', () => {
  it('picks the cheapest positive-priced unit and returns null when empty', () => {
    const p = project({
      unitConfigs: [
        unit({ id: 'u2', type: '3BHK', price: 9_500_000 }),
        unit({ id: 'u1', type: '2BHK', price: 6_000_000 }),
      ],
    })
    expect(lowestPricedUnit(p)?.id).toBe('u1')
    expect(lowestPricedUnit(project({ unitConfigs: [] }))).toBeNull()
  })
})

describe('financeRowsFor', () => {
  const now = new Date('2026-12-13')

  it('compares two projects at different prices using each project lowest-priced unit', () => {
    const lower = project({
      id: 'p-low',
      unitConfigs: [
        unit({ id: 'a1', price: 5_000_000 }),
        unit({ id: 'a2', price: 8_000_000 }),
      ],
    })
    const higher = project({
      id: 'p-high',
      unitConfigs: [unit({ id: 'b1', price: 11_000_000 })],
    })

    const fin = readyFinance({ monthlyIncome: 250_000, savings: 2_500_000 })
    const rLow = financeRowsFor(lower, fin, now)
    const rHigh = financeRowsFor(higher, fin, now)

    expect(rLow.unit?.id).toBe('a1')
    expect(rHigh.unit?.id).toBe('b1')
    expect(rLow.monthlyEmi).toBeLessThan(rHigh.monthlyEmi!)
    expect(rLow.cashNeeded).toBeLessThan(rHigh.cashNeeded!)
    expect(rLow.verdict).toBe('ready')
    expect(rHigh.verdict).toBe('short')
    expect(rLow.verdictRank!).toBeGreaterThan(rHigh.verdictRank!)
  })

  it('marks a project with expired RERA as Blocked', () => {
    const expired = project({ reraStatus: 'expired' })
    const summary = financeRowsFor(expired, readyFinance(), now)
    expect(summary.riskLevel).toBe('blocked')
    expect(summary.riskLabel).toBe('Blocked')
  })

  it('maps Clear, Check, and Unknown risk levels', () => {
    expect(financeRowsFor(project(), readyFinance(), now).riskLabel).toBe('Clear')
    expect(financeRowsFor(project({ litigation: true }), readyFinance(), now).riskLabel).toBe('Check')
    expect(financeRowsFor(project({ reraStatus: null }), readyFinance(), now).riskLabel).toBe('Unknown')
  })

  it('returns null plan fields when finance profile is not ready or project has no units', () => {
    const notReady = financeRowsFor(project(), DEFAULT_FINANCE, now)
    expect(notReady.plan).toBeNull()
    expect(notReady.eligibleLoan).toBeNull()
    expect(notReady.monthlyEmi).toBeNull()
    expect(notReady.cashNeeded).toBeNull()
    expect(notReady.riskLabel).toBe('Clear')

    const noUnits = financeRowsFor(project({ unitConfigs: [] }), readyFinance(), now)
    expect(noUnits.plan).toBeNull()
    expect(noUnits.unit).toBeNull()
  })
})
