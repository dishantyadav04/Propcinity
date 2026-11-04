import { describe, expect, it } from 'vitest'
import { calculateIntentScore, explainIntentScore } from '@/services/leads'
import { explainDbLeadScore } from '@/lib/lead-score-explain'
import type { LeadQualification } from '@/types/lead'

const base: LeadQualification = {
  projectId: 'p1',
  name: 'Test Buyer',
  phone: '9876543210',
  timeline: 'exploring',
  budgetReady: 'no_still_planning',
  financeType: 'unsure',
  decisionMaker: 'parents_involved',
  purpose: 'self_use',
}

const matrix: Partial<LeadQualification>[] = [
  {},
  { timeline: 'within_3_months' },
  { budgetReady: 'yes_full' },
  { financeType: 'loan_approved' },
  { decisionMaker: 'myself' },
  { virtualTourFirst: false },
  { familyJoining: true },
  {
    timeline: '3_6_months',
    budgetReady: 'yes_partial',
    financeType: 'loan_not_applied',
    decisionMaker: 'spouse_only',
    virtualTourFirst: false,
    familyJoining: true,
  },
  {
    timeline: 'within_3_months',
    budgetReady: 'yes_full',
    financeType: 'self_funded',
    decisionMaker: 'myself',
    virtualTourFirst: false,
    familyJoining: true,
  },
]

describe('explainIntentScore', () => {
  it('reasons always sum to the score used by calculateIntentScore', () => {
    for (const overrides of matrix) {
      const lead = { ...base, ...overrides }
      const explanation = explainIntentScore(lead)
      const sum = explanation.reasons.reduce((total, reason) => total + reason.points, 0)
      expect(sum).toBe(explanation.score)
      expect(calculateIntentScore(lead).intentScore).toBe(explanation.score)
      expect(calculateIntentScore(lead).intentLabel).toBe(explanation.label)
    }
  })

  it('keeps the documented point values and thresholds', () => {
    const hot = explainIntentScore({
      ...base,
      timeline: 'within_3_months',
      budgetReady: 'yes_full',
      financeType: 'self_funded',
      decisionMaker: 'myself',
      virtualTourFirst: false,
      familyJoining: true,
    })
    expect(hot.score).toBe(100)
    expect(hot.label).toBe('hot')

    const warm = explainIntentScore({ ...base, timeline: 'within_3_months', budgetReady: 'yes_partial' })
    expect(warm.label).toBe('warm')
  })

  it('maps a database row without changing the result', () => {
    const explanation = explainDbLeadScore({
      timeline: 'within_3_months',
      budget_ready: 'yes_full',
      finance_type: 'self_funded',
      decision_maker: 'myself',
      virtual_tour_first: false,
      family_joining: true,
    })
    expect(explanation.score).toBe(100)
    expect(explanation.reasons.reduce((total, reason) => total + reason.points, 0)).toBe(100)
  })
})
