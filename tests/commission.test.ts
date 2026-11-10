import { describe, expect, it } from 'vitest'
import { computeCommission, resolveCommissionRule } from '@/lib/commission'

describe('computeCommission', () => {
  it('applies the base rate to the whole deal when there is no tier', () => {
    expect(computeCommission(10_000_000, { rate: 3, threshold: 0, tierRate: 5 })).toBe(300_000)
    expect(computeCommission(10_000_000, { rate: 2.5, threshold: null, tierRate: null })).toBe(250_000)
  })

  it('charges the base rate up to the threshold and the tier rate above it', () => {
    // 3% of 1 Cr (threshold) = 3 L, plus 5% of the next 50 L = 2.5 L.
    expect(computeCommission(15_000_000, { rate: 3, threshold: 10_000_000, tierRate: 5 }))
      .toBe(550_000)
  })

  it('uses only the base rate when the deal is at or below the threshold', () => {
    expect(computeCommission(10_000_000, { rate: 3, threshold: 10_000_000, tierRate: 5 })).toBe(300_000)
    expect(computeCommission(8_000_000, { rate: 3, threshold: 10_000_000, tierRate: 5 })).toBe(240_000)
  })

  it('handles zero, negative and missing values', () => {
    expect(computeCommission(0, { rate: 3, threshold: 0, tierRate: 5 })).toBe(0)
    expect(computeCommission(-5, { rate: 3, threshold: 0, tierRate: 5 })).toBe(0)
    expect(computeCommission(null, { rate: 3, threshold: 0, tierRate: 5 })).toBe(0)
  })

  it('rounds to two decimals', () => {
    expect(computeCommission(1_234_567, { rate: 2.5, threshold: 0, tierRate: 0 })).toBe(30_864.18)
  })
})

describe('resolveCommissionRule', () => {
  it('prefers project values and falls back per field', () => {
    expect(resolveCommissionRule(
      { rate: 4, threshold: null, tierRate: null },
      { rate: 2, threshold: 5_000_000, tierRate: 6 },
    )).toEqual({ rate: 4, threshold: 5_000_000, tierRate: 6 })
  })

  it('treats unset values as zero', () => {
    expect(resolveCommissionRule({ rate: null, threshold: null, tierRate: null }))
      .toEqual({ rate: 0, threshold: 0, tierRate: 0 })
  })
})
