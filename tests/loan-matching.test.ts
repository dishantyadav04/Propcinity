import { describe, expect, it } from 'vitest'
import type { BankProduct } from '@/lib/finance-engine'
import { calculateAprPct, matchLenders, type MatchingProfile } from '@/lib/loan-matching'

const baseProfile: MatchingProfile = {
  monthlyIncome: 200_000,
  coApplicantIncome: 0,
  existingEmis: 0,
  age: 32,
  employment: 'salaried',
  savings: 2_000_000,
  creditBand: 'excellent',
  tenureYears: 20,
}

function makeProduct(overrides: Partial<BankProduct> = {}): BankProduct {
  return {
    id: overrides.id ?? 'prod-1',
    bankName: overrides.bankName ?? 'Alpha Bank',
    rateByBand: overrides.rateByBand ?? { excellent: 8.5, good: 8.75, fair: 9.25 },
    processingFeePct: overrides.processingFeePct ?? 0.5,
    processingFeeMin: overrides.processingFeeMin,
    processingFeeMax: overrides.processingFeeMax,
    maxLtvPct: overrides.maxLtvPct,
    maxTenureYears: overrides.maxTenureYears,
    minIncomeMonthly: overrides.minIncomeMonthly,
    selfEmployedPremiumPct: overrides.selfEmployedPremiumPct ?? 0,
    rateAsOf: overrides.rateAsOf ?? '2026-12-01',
    sourceUrl: overrides.sourceUrl,
  }
}

describe('calculateAprPct', () => {
  it('equals nominal rate when processing fee is zero', () => {
    expect(calculateAprPct(5_000_000, 8.5, 0, 240)).toBe(8.5)
  })

  it('exceeds nominal interest rate when a processing fee is charged', () => {
    const apr = calculateAprPct(5_000_000, 8.5, 59_000, 240)
    expect(apr).toBeGreaterThan(8.5)
    // On Rs 50L for 20 yrs, ~1.18% upfront fee adds roughly 0.14%-0.17% to APR
    expect(apr).toBeGreaterThan(8.6)
    expect(apr).toBeLessThan(8.8)
  })

  it('increases monotonically with higher processing fee for identical nominal rate', () => {
    const lowFeeApr = calculateAprPct(5_000_000, 8.5, 11_800, 120)
    const highFeeApr = calculateAprPct(5_000_000, 8.5, 118_000, 120)
    expect(highFeeApr).toBeGreaterThan(lowFeeApr)
  })
})

describe('matchLenders', () => {
  it('excludes lenders when combined income is below minIncomeMonthly', () => {
    const products = [
      makeProduct({ id: 'p-min', bankName: 'Prime Bank', minIncomeMonthly: 250_000 }),
      makeProduct({ id: 'p-ok', bankName: 'City Bank', minIncomeMonthly: 100_000 }),
    ]

    const result = matchLenders(baseProfile, 5_000_000, 7_000_000, products)
    expect(result.matched.map((m) => m.product.bankName)).toEqual(['City Bank'])
    expect(result.unmatched).toEqual([
      { bankName: 'Prime Bank', reason: 'Income is below the lender minimum' },
    ])
  })

  it('excludes lenders that do not offer to the borrower credit band', () => {
    const products = [
      makeProduct({ id: 'p-exc', bankName: 'Strict Bank', rateByBand: { excellent: 8.4 } }),
      makeProduct({ id: 'p-fair', bankName: 'Flexible Bank', rateByBand: { excellent: 8.5, fair: 9.2 } }),
    ]

    const result = matchLenders(
      { ...baseProfile, creditBand: 'fair' },
      4_000_000,
      6_000_000,
      products,
    )
    expect(result.matched.map((m) => m.product.bankName)).toEqual(['Flexible Bank'])
    expect(result.unmatched).toEqual([
      { bankName: 'Strict Bank', reason: 'Not offered for your credit score band' },
    ])
  })

  it('excludes lenders when loan amount exceeds RBI or lender LTV cap', () => {
    // Property price Rs 70L -> RBI LTV is 80% (Rs 56L).
    // Lender A caps LTV at 70% (Rs 49L); Lender B uses RBI 80% (Rs 56L).
    const products = [
      makeProduct({ id: 'p-ltv', bankName: 'Conservative Bank', maxLtvPct: 70 }),
      makeProduct({ id: 'p-std', bankName: 'Standard Bank' }),
    ]

    const result = matchLenders(baseProfile, 5_200_000, 7_000_000, products)
    expect(result.matched.map((m) => m.product.bankName)).toEqual(['Standard Bank'])
    expect(result.unmatched).toEqual([
      { bankName: 'Conservative Bank', reason: 'Amount is above the property value limit' },
    ])

    // Above RBI 75% LTV (> Rs 75L property: Rs 1 Cr -> max Rs 75L)
    const aboveRbi = matchLenders(baseProfile, 8_000_000, 10_000_000, [
      makeProduct({ id: 'p-std', bankName: 'Standard Bank' }),
    ])
    expect(aboveRbi.matched).toHaveLength(0)
    expect(aboveRbi.unmatched[0]).toEqual({
      bankName: 'Standard Bank',
      reason: 'Amount is above the property value limit',
    })
  })

  it('excludes lenders when loan amount exceeds what income supports (FOIR)', () => {
    const lowIncomeProfile: MatchingProfile = {
      ...baseProfile,
      monthlyIncome: 60_000,
      existingEmis: 10_000,
    }
    const products = [makeProduct({ id: 'p-1', bankName: 'Metro Bank' })]

    const result = matchLenders(lowIncomeProfile, 5_000_000, 7_000_000, products)
    expect(result.matched).toHaveLength(0)
    expect(result.unmatched).toEqual([
      { bankName: 'Metro Bank', reason: 'Amount is above what your income supports' },
    ])
  })

  it('excludes lenders when age leaves no remaining tenure', () => {
    const olderProfile: MatchingProfile = {
      ...baseProfile,
      age: 62,
      employment: 'salaried',
    }
    const result = matchLenders(olderProfile, 3_000_000, 5_000_000, [makeProduct()])
    expect(result.matched).toHaveLength(0)
    expect(result.unmatched).toEqual([{ bankName: 'Alpha Bank', reason: 'Age and tenure limit' }])
  })

  it('sorts matched lenders by lowest APR including processing fee, not nominal interest rate alone', () => {
    // On a 5-year Rs 50L loan:
    // - LowRateHighFee: 8.40% nominal + 2.5% processing fee (+18% GST = Rs 1,47,500) -> higher APR (~9.65%)
    // - SlightlyHigherRateZeroFee: 8.60% nominal + 0% fee -> lower APR (8.60%)
    // - MidRateLowFee: 8.50% nominal + 0.25% fee (+18% GST = Rs 14,750) -> APR (~8.62%)
    const shortTenureProfile: MatchingProfile = {
      ...baseProfile,
      monthlyIncome: 400_000,
      tenureYears: 5,
    }
    const products = [
      makeProduct({
        id: 'p-high-fee',
        bankName: 'Low Rate High Fee Bank',
        rateByBand: { excellent: 8.4 },
        processingFeePct: 2.5,
      }),
      makeProduct({
        id: 'p-mid',
        bankName: 'Mid Rate Low Fee Bank',
        rateByBand: { excellent: 8.5 },
        processingFeePct: 0.25,
      }),
      makeProduct({
        id: 'p-zero-fee',
        bankName: 'Zero Fee Bank',
        rateByBand: { excellent: 8.6 },
        processingFeePct: 0,
      }),
    ]

    const result = matchLenders(shortTenureProfile, 5_000_000, 7_000_000, products)
    expect(result.unmatched).toHaveLength(0)
    expect(result.matched).toHaveLength(3)

    // Verify APR is distinct from nominal rate when fee > 0
    const highFeeOffer = result.matched.find((m) => m.product.id === 'p-high-fee')!
    expect(highFeeOffer.aprPct).toBeGreaterThan(highFeeOffer.ratePct)

    // Sorted strictly by APR ascending
    expect(result.matched.map((m) => m.product.bankName)).toEqual([
      'Zero Fee Bank',
      'Mid Rate Low Fee Bank',
      'Low Rate High Fee Bank',
    ])
    expect(result.matched[0].aprPct).toBeLessThan(result.matched[1].aprPct)
    expect(result.matched[1].aprPct).toBeLessThan(result.matched[2].aprPct)
  })
})
