import { describe, expect, it } from 'vitest'
import { STALE_AFTER_DAYS, applyLeadFilters, staleCutoffIso } from '@/lib/lead-filters'
import { LEAD_VIEWS, viewCount, viewPatch } from '@/lib/lead-views'
import type { LeadCounts } from '@/types/admin-lead'

type Call = { method: string; args: unknown[] }

function recorder() {
  const calls: Call[] = []
  const query = new Proxy({} as Record<string, unknown>, {
    get: (_target, property) => (...args: unknown[]) => {
      calls.push({ method: String(property), args })
      return query
    },
  })
  return { query, calls }
}

const find = (calls: Call[], method: string) => calls.filter((call) => call.method === method)

describe('stale lead filter', () => {
  it('uses a seven-day cutoff', () => {
    const now = new Date('2026-11-09T12:00:00.000Z')

    expect(STALE_AFTER_DAYS).toBe(7)
    expect(staleCutoffIso(now)).toBe('2026-11-02T12:00:00.000Z')
  })

  it('matches old leads with no follow-up and no recent contact', () => {
    const { query, calls } = recorder()

    applyLeadFilters(query as never, new URLSearchParams('stale=1&scope=all'))

    const cutoff = find(calls, 'lt')[0]?.args[1]
    expect(find(calls, 'lt')).toEqual([{ method: 'lt', args: ['created_at', cutoff] }])
    expect(find(calls, 'is')).toEqual([{ method: 'is', args: ['next_follow_up_at', null] }])
    expect(find(calls, 'or')).toEqual([
      { method: 'or', args: [`last_contacted_at.is.null,last_contacted_at.lt.${cutoff}`] },
    ])
  })

  it('does not add stale clauses without the filter', () => {
    const { query, calls } = recorder()

    applyLeadFilters(query as never, new URLSearchParams('scope=all'))

    expect(find(calls, 'or')).toEqual([])
    expect(find(calls, 'is')).toEqual([])
  })

  it('exposes a saved Stale view with its own count', () => {
    const view = LEAD_VIEWS.find((item) => item.id === 'stale')
    expect(view).toMatchObject({ label: 'Stale', params: { stale: '1' } })
    expect(viewPatch('stale')).toMatchObject({ stale: '1', view: 'stale', page: '1' })

    const counts: LeadCounts = {
      all: 0,
      coldPool: 0,
      activeConsultations: 0,
      uncontacted: 0,
      hotUncontacted: 0,
      overdue: 0,
      stale: 3,
      dueToday: 0,
      unassigned: 0,
      siteVisitsThisWeek: 0,
    }
    expect(viewCount('stale', counts)).toBe(3)
  })
})
