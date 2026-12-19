import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Project, UnitConfig } from '@/types/project'
import {
  buildOffers,
  constructionCarry,
  deriveRiskFlags,
  incomeBasedLoan,
  maxAffordablePrice,
  maxTenureMonths,
  planFunding,
  quoteProducts,
  simulatePrepayment,
  type FinanceProfile,
} from '@/lib/finance-engine'
import { rateAgeDays } from '@/lib/loan-product-schema'
import { buildAmortisationSchedule, oldestRateMeta } from '@/lib/loans-helpers'
import { DEFAULT_FINANCE, isFinanceReady, normalizeFinance } from '@/lib/finance-profile'

const unit: UnitConfig = {
  id: 'u1',
  type: '2BHK',
  area: 800,
  price: 6_000_000,
  priceIsPlus: false,
  pricePerSqFt: 7500,
  parking: 0,
}

const project = (o: Partial<Project> = {}): Project => ({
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
  ...o,
})

const profile = (o: Partial<FinanceProfile> = {}): FinanceProfile => ({
  monthlyIncome: 200_000,
  existingEmis: 0,
  age: 32,
  employment: 'salaried',
  savings: 2_500_000,
  creditBand: 'good',
  ...o,
})

describe('finance edge cases (hardening)', () => {
  it('handles age boundaries for salaried and self-employed borrowers', () => {
    expect(maxTenureMonths(profile({ age: 20, employment: 'salaried' }))).toBe(0)
    expect(maxTenureMonths(profile({ age: 21, employment: 'salaried' }))).toBe(30 * 12)
    expect(maxTenureMonths(profile({ age: 59, employment: 'salaried' }))).toBe(12)
    expect(maxTenureMonths(profile({ age: 60, employment: 'salaried' }))).toBe(0)
    expect(maxTenureMonths(profile({ age: 64, employment: 'self_employed' }))).toBe(12)
    expect(maxTenureMonths(profile({ age: 65, employment: 'self_employed' }))).toBe(0)

    expect(isFinanceReady(normalizeFinance({ monthlyIncome: 100_000, age: 20 }))).toBe(false)
    expect(isFinanceReady(normalizeFinance({ monthlyIncome: 100_000, age: 21 }))).toBe(true)
    expect(isFinanceReady(normalizeFinance({ monthlyIncome: 100_000, age: 70 }))).toBe(true)
    expect(isFinanceReady(normalizeFinance({ monthlyIncome: 100_000, age: 71 }))).toBe(false)
  })

  it('handles zero income and zero tenure cleanly without NaN or Infinity', () => {
    const zeroIncome = profile({ monthlyIncome: 0, coApplicantIncome: 0 })
    expect(incomeBasedLoan(zeroIncome, 8.5, 240)).toBe(0)

    const zeroIncomePlan = planFunding(project(), unit, zeroIncome, { ratePct: 8.5, tenureYears: 20 })
    expect(zeroIncomePlan.eligibleLoan).toBe(0)
    expect(zeroIncomePlan.emiToIncome).toBeNull()
    expect(zeroIncomePlan.verdict).toBe('not_eligible')

    const zeroTenurePlan = planFunding(project(), unit, profile(), { ratePct: 8.5, tenureYears: 0 })
    expect(zeroTenurePlan.tenureMonths).toBe(0)
    expect(zeroTenurePlan.bindingLimit).toBe('tenure')
    expect(zeroTenurePlan.verdict).toBe('not_eligible')
    expect(maxAffordablePrice(profile(), { ratePct: 8.5, tenureYears: 0 })).toBe(0)
  })

  it('handles empty bank lists cleanly in buildOffers and quoteProducts', () => {
    const plan = planFunding(project(), unit, profile(), { ratePct: 8.5, tenureYears: 20 })
    expect(buildOffers(project(), plan, profile(), [])).toEqual({ offers: [], skipped: [] })
    expect(quoteProducts(4_000_000, 20, profile(), [])).toEqual({ quotes: [], skipped: [] })
  })

  it('handles malformed dates safely across risk flags, carry, and rateAgeDays', () => {
    const now = new Date('2026-12-19T00:00:00Z')
    expect(rateAgeDays('', now)).toBe(Infinity)
    expect(rateAgeDays('not-a-date', now)).toBe(Infinity)
    expect(oldestRateMeta([{ rateAsOf: 'not-a-date' }], now).isStale).toBe(true)

    const badDateProject = project({
      possessionDate: 'TBD',
      reraPossessionDate: 'invalid',
      reraExpiry: 'invalid',
    })
    expect(constructionCarry(badDateProject, 4_000_000, 8.5, profile(), now)).toBeNull()
    expect(() => deriveRiskFlags(badDateProject, now)).not.toThrow()
  })

  it('handles zero principal and negative extra payments in prepayment and amortisation', () => {
    expect(simulatePrepayment(0, 8.5, 240, 5000)).toEqual({
      monthsSaved: 0,
      interestSaved: 0,
      newTenureMonths: 0,
    })
    expect(simulatePrepayment(5_000_000, 8.5, 240, -5000, -1000)).toMatchObject({
      monthsSaved: 0,
      interestSaved: 0,
    })
    expect(buildAmortisationSchedule(5_000_000, 8.5, 0)).toEqual([])
    expect(buildAmortisationSchedule(-100, 8.5, 20)).toEqual([])
  })

  it('lazy-loads FinanceTab via next/dynamic on the project page and avoids direct localStorage in FinanceTab', () => {
    const detailSource = readFileSync(
      resolve(process.cwd(), 'components/property/ProjectDetailClient.tsx'),
      'utf8',
    )
    expect(detailSource).toMatch(/const FinanceTab = dynamic\(\(\) => import\(["']@\/components\/property\/FinanceTab["']\)/)

    const financeTabSource = readFileSync(
      resolve(process.cwd(), 'components/property/FinanceTab.tsx'),
      'utf8',
    )
    expect(financeTabSource).not.toContain('localStorage')
    expect(DEFAULT_FINANCE.v).toBe(2)
  })
})
