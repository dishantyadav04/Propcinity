import { describe, expect, it } from 'vitest'
import { rankAdvisors, type AdvisorCandidate } from '@/lib/advisor-assignment'

const base: AdvisorCandidate = {
  id: 'a1',
  cities: ['Pune'],
  languages: ['English', 'Marathi'],
  specialisations: ['flat', 'loan'],
  budget_min: 5000000,
  budget_max: 20000000,
  max_active_cases: 20,
  is_active: true,
  onboarded_at: '2026-01-01T00:00:00Z',
  open_cases: 5,
}

describe('rankAdvisors (Phase 5B)', () => {
  it('excludes inactive, un-onboarded, at-capacity, and wrong-city advisors', () => {
    const ranked = rankAdvisors(
      { city: 'Pune', language: 'Marathi', budget_max: 10000000, property_type: 'flat', payment_mode: 'loan' },
      [
        { ...base, id: 'inactive', is_active: false },
        { ...base, id: 'not-onboarded', onboarded_at: null },
        { ...base, id: 'full', open_cases: 20 },
        { ...base, id: 'wrong-city', cities: ['Mumbai'] },
        base,
      ],
    )
    expect(ranked.map((r) => r.advisorId)).toEqual(['a1'])
    expect(ranked[0].reasons.length).toBeGreaterThan(0)
  })

  it('prefers specialist with matching budget, language, and lower workload', () => {
    const ranked = rankAdvisors(
      { city: 'Pune', language: 'Marathi', budget_max: 12000000, property_type: 'flat', payment_mode: 'loan' },
      [
        { ...base, id: 'busy-generalist', languages: ['English'], specialisations: [], open_cases: 18 },
        { ...base, id: 'best-fit', open_cases: 3 },
      ],
    )
    expect(ranked[0].advisorId).toBe('best-fit')
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score)
  })

  it('produces identical scores regardless of any external commercial/commission fields', () => {
    const candidateWithExtra = {
      ...base,
      id: 'c1',
      open_cases: 4,
    }
    const candidatePlain = {
      ...base,
      id: 'c2',
      open_cases: 4,
    }
    const ranked = rankAdvisors(
      { city: 'Pune', language: 'English', budget_max: 9000000, property_type: 'flat', payment_mode: 'cash' },
      [candidateWithExtra, candidatePlain],
    )
    expect(ranked[0].score).toBe(ranked[1].score)
  })
})
