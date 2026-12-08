import { describe, expect, it } from 'vitest'
import {
  buyerProfileSchema,
  evaluateBudgetReadiness,
  getStepsForPaymentMode,
  profileToUserIntent,
} from '@/lib/decision-profile'

describe('decision profile & budget readiness', () => {
  it('skips the income_emi step for cash buyers and includes it for loan buyers', () => {
    expect(getStepsForPaymentMode('loan')).toContain('income_emi')
    expect(getStepsForPaymentMode('cash')).not.toContain('income_emi')
  })

  it('rates a comfortable loan buyer as green with 3 tips and disclaimer', () => {
    const res = evaluateBudgetReadiness({
      payment_mode: 'loan',
      property_type: 'flat',
      budget_max: 12_500_000,
      monthly_income: 350_000,
      existing_emis: 10_000,
      down_payment: 4_500_000,
    })

    expect(res.readiness).toBe('green')
    expect(res.estimatedEmi).toBeGreaterThan(0)
    expect(res.tips).toHaveLength(3)
    expect(res.disclaimer.toLowerCase()).toContain('not financial')
    expect(res.outlay.totalAllIn).toBeGreaterThan(res.outlay.basePropertyPrice)
  })

  it('rates an over-leveraged loan buyer as red and reduces realisticBudget', () => {
    const res = evaluateBudgetReadiness({
      payment_mode: 'loan',
      property_type: 'flat',
      budget_max: 25_000_000,
      monthly_income: 120_000,
      existing_emis: 40_000,
      down_payment: 2_000_000,
    })

    expect(res.readiness).toBe('red')
    expect(res.realisticBudget).toBeLessThan(25_000_000)
  })

  it('computes cash buyer outlay without loan EMI and waives GST on land', () => {
    const res = evaluateBudgetReadiness({
      payment_mode: 'cash',
      property_type: 'land',
      budget_max: 10_000_000,
      monthly_income: null,
      existing_emis: 0,
      down_payment: 11_000_000,
    })

    expect(res.paymentMode).toBe('cash')
    expect(res.loanAmount).toBe(0)
    expect(res.estimatedEmi).toBe(0)
    expect(res.readiness).toBe('green')
  })

  it('validates input with zod and bridges cleanly to UserIntent', () => {
    const parsed = buyerProfileSchema.parse({
      goal: 'invest',
      property_type: 'house',
      city: 'Pune',
      payment_mode: 'cash',
      budget_max: 18_000_000,
      work_location: 'Baner',
      preferred_localities: ['Bavdhan'],
    })
    const intent = profileToUserIntent(parsed)
    expect(intent.purpose).toBe('investment')
    expect(intent.propertyType).toEqual(['Villa'])
    expect(intent.subLocations).toEqual(['Bavdhan', 'Baner'])
  })
})
