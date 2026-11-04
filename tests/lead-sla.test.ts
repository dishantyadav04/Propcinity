import { describe, expect, it } from 'vitest'
import { firstContactSla, relativeTime } from '@/lib/lead-sla'

const HOUR = 3_600_000
const now = new Date('2026-11-04T12:00:00.000Z').getTime()

function lead(overrides: Partial<Parameters<typeof firstContactSla>[0]> = {}) {
  return {
    intent_label: 'hot' as const,
    created_at: new Date(now - 30 * 60_000).toISOString(),
    first_contacted_at: null,
    status: 'new',
    ...overrides,
  }
}

describe('firstContactSla', () => {
  it('returns na for closed leads', () => {
    expect(firstContactSla(lead({ status: 'closed_won' }), now).state).toBe('na')
    expect(firstContactSla(lead({ status: 'rejected' }), now).state).toBe('na')
  })

  it('returns met once contacted', () => {
    const result = firstContactSla(lead({ first_contacted_at: new Date(now - 2 * HOUR).toISOString() }), now)
    expect(result.state).toBe('met')
    expect(result.label).toContain('Contacted')
  })

  it('uses a 2 hour window for hot leads', () => {
    const result = firstContactSla(lead({ created_at: new Date(now - 30 * 60_000).toISOString() }), now)
    expect(result.state).toBe('ok')
    expect(result.msRemaining).toBe(90 * 60_000)
  })

  it('marks due_soon inside the last 25 percent of the window', () => {
    const result = firstContactSla(lead({ created_at: new Date(now - 100 * 60_000).toISOString() }), now)
    expect(result.state).toBe('due_soon')
    expect(result.label).toBe('Due in 20m')
  })

  it('marks breached after the window', () => {
    const result = firstContactSla(lead({ created_at: new Date(now - 3 * HOUR).toISOString() }), now)
    expect(result.state).toBe('breached')
    expect(result.label).toBe('Breached 1h ago')
  })

  it('defaults to the warm window when intent is missing', () => {
    const result = firstContactSla(lead({ intent_label: null, created_at: new Date(now - 2 * HOUR).toISOString() }), now)
    expect(result.state).toBe('ok')
    expect(result.msRemaining).toBe(22 * HOUR)
  })
})

describe('relativeTime', () => {
  it('formats past and future times', () => {
    expect(relativeTime(new Date(now - 2 * 86_400_000).toISOString(), now)).toBe('2d ago')
    expect(relativeTime(new Date(now + 3 * HOUR).toISOString(), now)).toBe('in 3h')
    expect(relativeTime(null, now)).toBe('Not set')
  })
})
