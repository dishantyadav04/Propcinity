import { describe, expect, it } from 'vitest'
import type { Project, UnitConfig } from '@/types/project'
import { buildOffers, planFunding, quoteProducts, type BankProduct, type FinanceProfile } from '@/lib/finance-engine'
import {
  buildAmortisationSchedule,
  classifyBankCategory,
  computeConsultantDiagnosis,
  exploreBudgetHref,
  isLoanGuideBlog,
  oldestRateMeta,
  simulateBalanceTransfer,
} from '@/lib/loans-helpers'

const unit: UnitConfig = {
  id: 'u1',
  type: '2BHK',
  area: 800,
  price: 6_000_000,
  priceIsPlus: false,
  pricePerSqFt: 7500,
  parking: 0,
}

const project = {
  id: 'p1',
  slug: 'p1',
  name: 'P',
  builderName: 'B',
  location: 'Baner',
  city: 'Pune',
  lat: 0,
  lng: 0,
  tagline: '',
  description: '',
  reraStatus: 'registered',
  reraId: 'P1',
  possessionDate: '2028-06-30',
  unitConfigs: [unit],
  pros: [],
  cons: [],
  amenities: [],
  images: [],
  constructionStatus: 'under_construction',
  constructionPercent: 30,
  litigation: false,
  isPublished: true,
} as Project

const profile: FinanceProfile = {
  monthlyIncome: 300_000,
  existingEmis: 0,
  age: 32,
  employment: 'salaried',
  savings: 3_000_000,
  creditBand: 'good',
}

const demoProduct: BankProduct = {
  id: 'b1',
  bankName: 'Demo Bank A',
  rateByBand: { excellent: 8.4, good: 8.65, fair: 9.1 },
  processingFeePct: 0.5,
  processingFeeMin: 5000,
  processingFeeMax: 25000,
  rateAsOf: '2026-12-01',
}

describe('quoteProducts and buildOffers parity', () => {
  it('agree on EMI, processing fee, and 7-year cost for the same product and loan', () => {
    const plan = planFunding(project, unit, profile, { ratePct: 8.5, tenureYears: 20 })
    const { offers } = buildOffers(project, plan, profile, [demoProduct])
    const { quotes } = quoteProducts(plan.eligibleLoan, 20, profile, [demoProduct])

    expect(offers).toHaveLength(1)
    expect(quotes).toHaveLength(1)
    expect(quotes[0].ratePct).toBe(offers[0].ratePct)
    expect(quotes[0].emi).toBe(offers[0].emi)
    expect(quotes[0].processingFee).toBe(offers[0].processingFee)
    expect(quotes[0].totalCostOverHolding).toBe(offers[0].totalCostOverHolding)
  })
})

describe('exploreBudgetHref', () => {
  it('maps affordable prices to Explore budget buckets', () => {
    expect(exploreBudgetHref(0)).toBe('/explore')
    expect(exploreBudgetHref(4_500_000)).toBe('/explore?budget=under-50')
    expect(exploreBudgetHref(8_500_000)).toBe('/explore?budget=50-1cr')
    expect(exploreBudgetHref(15_000_000)).toBe('/explore?budget=1cr-2cr')
    expect(exploreBudgetHref(25_000_000)).toBe('/explore?budget=2cr-plus')
  })
})

describe('buildAmortisationSchedule', () => {
  it('amortises balance down to zero over full tenure', () => {
    const rows = buildAmortisationSchedule(5_000_000, 8.5, 20)
    expect(rows).toHaveLength(20)
    expect(rows[0].openingBalance).toBe(5_000_000)
    expect(rows[rows.length - 1].closingBalance).toBe(0)
    expect(rows[0].interestPaid).toBeGreaterThan(rows[0].principalPaid)
    expect(rows[rows.length - 1].principalPaid).toBeGreaterThan(rows[rows.length - 1].interestPaid)
    expect(buildAmortisationSchedule(0, 8.5, 20)).toEqual([])
  })
})

describe('oldestRateMeta', () => {
  it('finds the oldest rateAsOf date and flags stale rates past 45 days', () => {
    const now = new Date('2026-12-19T00:00:00Z')
    expect(oldestRateMeta([], now)).toEqual({ oldestDate: null, maxAgeDays: 0, isStale: false })

    const fresh = oldestRateMeta([{ rateAsOf: '2026-12-10' }, { rateAsOf: '2026-12-01' }], now)
    expect(fresh).toEqual({ oldestDate: '2026-12-01', maxAgeDays: 18, isStale: false })

    const stale = oldestRateMeta([{ rateAsOf: '2026-12-10' }, { rateAsOf: '2026-10-01' }], now)
    expect(stale.oldestDate).toBe('2026-10-01')
    expect(stale.isStale).toBe(true)
  })
})

describe('isLoanGuideBlog', () => {
  it('matches loan categories and finance tags', () => {
    expect(isLoanGuideBlog({ category: 'Home Loans', tags: [] })).toBe(true)
    expect(isLoanGuideBlog({ category: 'Buying Guide', tags: ['pre-emi', 'home-loan'] })).toBe(true)
    expect(isLoanGuideBlog({ category: 'Neighborhoods', tags: ['baner', 'pune'] })).toBe(false)
  })
})

describe('classifyBankCategory', () => {
  it('separates PSU banks, Private banks, and HFCs', () => {
    expect(classifyBankCategory('State Bank of India')).toBe('psu')
    expect(classifyBankCategory('Bank of Baroda')).toBe('psu')
    expect(classifyBankCategory('HDFC Bank')).toBe('private')
    expect(classifyBankCategory('LIC Housing Finance')).toBe('hfc')
    expect(classifyBankCategory('Bajaj Housing Finance')).toBe('hfc')
  })
})

describe('simulateBalanceTransfer', () => {
  it('computes net savings and break-even months when moving to a lower rate', () => {
    const res = simulateBalanceTransfer({
      outstandingLoan: 5_000_000,
      currentRatePct: 9.5,
      remainingYears: 15,
      profile,
      products: [demoProduct],
    })
    expect(res.currentEmi).toBeGreaterThan(0)
    expect(res.quotes).toHaveLength(1)
    expect(res.quotes[0].rateDropPct).toBeCloseTo(0.85, 2)
    expect(res.quotes[0].monthlySaving).toBeGreaterThan(0)
    expect(res.quotes[0].netSavings).toBeGreaterThan(0)
    expect(res.quotes[0].breakEvenMonths).toBeGreaterThan(0)
  })
})

describe('computeConsultantDiagnosis', () => {
  it('flags income bottleneck and suggests boosters when target loan exceeds eligibility', () => {
    const diag = computeConsultantDiagnosis({
      profile: { ...profile, monthlyIncome: 100_000, existingEmis: 20_000 },
      targetLoan: 8_000_000,
      ratePct: 8.5,
      tenureYears: 20,
    })
    expect(diag.tier).toBe('needs_action')
    expect(diag.bottleneck).toBe('income')
    expect(diag.boosters.some((b) => b.id === 'co_applicant')).toBe(true)
    expect(diag.boosters.some((b) => b.id === 'close_emis')).toBe(true)
  })
})
