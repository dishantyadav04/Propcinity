import { describe, expect, it } from 'vitest'
import { loanProductSchema, rateAgeDays, toBankProduct } from '@/lib/loan-product-schema'

const valid = {
  bank_id: '11111111-1111-4111-8111-111111111111',
  rate_by_band: { good: 8.6 },
  processing_fee_pct: 0.5,
  rate_as_of: '2026-12-01',
}

describe('loanProductSchema', () => {
  it('accepts a minimal product and applies defaults', () => {
    const r = loanProductSchema.parse(valid)
    expect(r).toMatchObject({ product_type: 'home_loan', self_employed_premium_pct: 0, is_active: true })
  })
  it('requires at least one rate and a sane range', () => {
    expect(loanProductSchema.safeParse({ ...valid, rate_by_band: {} }).success).toBe(false)
    expect(loanProductSchema.safeParse({ ...valid, rate_by_band: { good: 1 } }).success).toBe(false)
    expect(loanProductSchema.safeParse({ ...valid, rate_by_band: { good: 40 } }).success).toBe(false)
  })
  it('rejects min fee above max fee and bad dates', () => {
    expect(loanProductSchema.safeParse({ ...valid, processing_fee_min: 9000, processing_fee_max: 1000 }).success).toBe(false)
    expect(loanProductSchema.safeParse({ ...valid, rate_as_of: '01-12-2026' }).success).toBe(false)
  })
})

describe('toBankProduct', () => {
  const row = {
    id: 'p1', product_type: 'home_loan', rate_by_band: { good: 8.6 }, self_employed_premium_pct: '0.25',
    processing_fee_pct: '0.5', processing_fee_min: 5000, processing_fee_max: null, max_ltv_pct: null,
    max_tenure_years: 30, min_income_monthly: null, rate_as_of: '2026-12-01', source_url: null,
    banks: { name: 'Demo Bank A', aliases: ['dba'] },
  }
  it('maps numerics, nulls and aliases', () => {
    expect(toBankProduct(row)).toMatchObject({
      id: 'p1', bankName: 'Demo Bank A', aliases: ['dba'], selfEmployedPremiumPct: 0.25, processingFeePct: 0.5,
      processingFeeMin: 5000, processingFeeMax: undefined, maxLtvPct: undefined, maxTenureYears: 30,
    })
  })
  it('returns null when the bank join is missing', () => {
    expect(toBankProduct({ ...row, banks: null })).toBeNull()
  })
})

describe('rateAgeDays', () => {
  it('counts days and treats garbage as infinitely old', () => {
    expect(rateAgeDays('2026-12-01', new Date('2026-12-13T12:00:00Z'))).toBe(12)
    expect(rateAgeDays('nope')).toBe(Infinity)
  })
})
