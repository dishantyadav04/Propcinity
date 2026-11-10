import { describe, expect, it } from 'vitest'
import {
  MAX_BULK_LEADS,
  leadBulkSchema,
  leadPatchSchema,
  normalizePhone,
} from '@/lib/lead-crm'

const future = new Date(Date.now() + 86_400_000).toISOString()
const later = new Date(Date.now() + 2 * 86_400_000).toISOString()

describe('leadPatchSchema', () => {
  it('requires a reason when closing as lost', () => {
    expect(leadPatchSchema.safeParse({ status: 'closed_lost' }).success).toBe(false)
    expect(leadPatchSchema.safeParse({ status: 'rejected' }).success).toBe(false)
    expect(leadPatchSchema.safeParse({ status: 'closed_lost', lost_reason: 'budget_mismatch' }).success).toBe(true)
  })

  it('requires the final deal value when marking a lead won', () => {
    expect(leadPatchSchema.safeParse({ status: 'closed_won' }).success).toBe(false)
    expect(leadPatchSchema.safeParse({ status: 'closed_won', closed_value: 0 }).success).toBe(false)
    expect(leadPatchSchema.safeParse({ status: 'closed_won', closed_value: 8_500_000 }).success).toBe(true)
  })

  it('requires a future site visit date', () => {
    expect(leadPatchSchema.safeParse({ status: 'site_visit_scheduled' }).success).toBe(false)
    expect(leadPatchSchema.safeParse({
      status: 'site_visit_scheduled',
      site_visit_at: new Date(Date.now() - 1000).toISOString(),
    }).success).toBe(false)
    expect(leadPatchSchema.safeParse({ status: 'site_visit_scheduled', site_visit_at: future }).success).toBe(true)
  })

  it('accepts ordinary status and assignment updates', () => {
    expect(leadPatchSchema.safeParse({ status: 'contacted' }).success).toBe(true)
    expect(leadPatchSchema.safeParse({ next_follow_up_at: future }).success).toBe(true)
    expect(leadPatchSchema.safeParse({ assigned_to: null }).success).toBe(true)
  })
})

describe('leadBulkSchema', () => {
  const ids = Array.from({ length: MAX_BULK_LEADS }, (_, index) => {
    const suffix = String(index + 1).padStart(12, '0')
    return `11111111-1111-1111-1111-${suffix}`
  })

  it('caps bulk operations at 100 leads', () => {
    expect(leadBulkSchema.safeParse({ ids, action: 'assign', value: 'unassigned' }).success).toBe(true)
    expect(leadBulkSchema.safeParse({ ids: [...ids, ids[0]], action: 'assign', value: 'unassigned' }).success).toBe(false)
  })

  it('requires lost reasons and visit dates for bulk status changes', () => {
    expect(leadBulkSchema.safeParse({ ids, action: 'status', value: 'closed_lost' }).success).toBe(false)
    expect(leadBulkSchema.safeParse({ ids, action: 'status', value: 'closed_lost', lost_reason: 'other' }).success).toBe(true)
    expect(leadBulkSchema.safeParse({ ids, action: 'status', value: 'closed_won' }).success).toBe(false)
    expect(leadBulkSchema.safeParse({ ids, action: 'status', value: 'site_visit_scheduled' }).success).toBe(false)
    expect(leadBulkSchema.safeParse({
      ids,
      action: 'status',
      value: 'site_visit_scheduled',
      site_visit_at: later,
    }).success).toBe(true)
  })

  it('validates follow-up values', () => {
    expect(leadBulkSchema.safeParse({ ids, action: 'follow_up', value: future }).success).toBe(true)
    expect(leadBulkSchema.safeParse({ ids, action: 'follow_up', value: 'tomorrow' }).success).toBe(false)
  })
})

describe('normalizePhone', () => {
  it('keeps the last 10 digits only', () => {
    expect(normalizePhone('+91 98765 43210')).toBe('9876543210')
    expect(normalizePhone('098765-43210')).toBe('9876543210')
    expect(normalizePhone(null)).toBe('')
    expect(normalizePhone('123')).toBe('123')
  })
})
