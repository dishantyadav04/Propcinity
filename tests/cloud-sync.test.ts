import { describe, it, expect } from 'vitest'
import { rebuildIntentFromRow, stampIntent } from '@/lib/cloud-sync'

describe('cloud-sync intent rebuild', () => {
  it('onboarding-style row (partial intent_data) is completed from the columns', () => {
    const row = {
      intent_data: { subLocations: ['Wakad'], propertyType: ['apartment'], preferences: [], importanceRatings: {} },
      budget_min: 8000000, budget_max: 15000000, city: 'Pune', bhk_types: ['2BHK'],
      purpose: 'self-use', timeline: 'ready', work_location: 'Hinjewadi',
      updated_at: '2026-10-20T10:00:00.000Z',
    }
    const out = rebuildIntentFromRow(row)
    expect(out.budget).toEqual({ min: 8000000, max: 15000000, isOpenMax: false })
    expect(out.bhkType).toEqual(['2BHK'])
    expect(out.city).toBe('Pune')
    expect(out.workLocation).toBe('Hinjewadi')
    expect(out.subLocations).toEqual(['Wakad'])
    expect(out.updatedAt).toBe('2026-10-20T10:00:00.000Z')
  })

  it('a complete intent_data wins over the columns and keeps its own timestamp', () => {
    const row = {
      intent_data: { budget: { min: 1, max: 2, isOpenMax: false }, city: 'Mumbai', updatedAt: '2026-10-25T00:00:00.000Z' },
      budget_min: 9, budget_max: 9, city: 'Pune', updated_at: '2026-10-01T00:00:00.000Z',
    }
    const out = rebuildIntentFromRow(row)
    expect(out.budget.min).toBe(1)
    expect(out.city).toBe('Mumbai')
    expect(out.updatedAt).toBe('2026-10-25T00:00:00.000Z')
  })

  it('open-ended budget (null max) becomes isOpenMax', () => {
    const out = rebuildIntentFromRow({ budget_min: 5000000, budget_max: null })
    expect(out.budget.isOpenMax).toBe(true)
  })

  it('stampIntent adds a fresh ISO timestamp without losing fields', () => {
    const out = stampIntent({ city: 'Pune' })
    expect(out.city).toBe('Pune')
    expect(Number.isNaN(Date.parse(out.updatedAt))).toBe(false)
  })
})
