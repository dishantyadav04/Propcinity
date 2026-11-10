import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  auditDiff,
  auditIp,
  clipAuditValue,
  formatAuditValue,
  sanitizeAuditMeta,
  shallowDiff,
} from '@/lib/audit'

describe('shallowDiff', () => {
  it('reports only changed fields', () => {
    const diff = shallowDiff(
      { name: 'A', price: 100, city: 'Pune' },
      { name: 'A', price: 120, city: 'Pune' },
    )

    expect(Object.keys(diff)).toEqual(['price'])
    expect(diff.price).toEqual([100, 120])
  })

  it('redacts phone, email and name values', () => {
    const diff = shallowDiff(
      { phone: '9999999999', email: 'old@example.com', name: 'Old name' },
      { phone: '8888888888', email: 'new@example.com', name: 'New name' },
    )

    expect(diff).toEqual({
      phone: ['[redacted]', '[redacted]'],
      email: ['[redacted]', '[redacted]'],
      name: ['[redacted]', '[redacted]'],
    })
  })

  it('treats a missing row as a creation diff', () => {
    expect(shallowDiff(null, { slug: 'new-project' })).toEqual({
      slug: [undefined, 'new-project'],
    })
  })
})

describe('clipAuditValue', () => {
  it('clips strings over 200 characters', () => {
    const long = 'x'.repeat(250)
    const clipped = clipAuditValue(long) as string

    expect(clipped).toHaveLength(201)
    expect(clipped.endsWith('…')).toBe(true)
    expect(clipAuditValue('short')).toBe('short')
  })

  it('summarises arrays and objects', () => {
    expect(clipAuditValue(['a', 'b', 'c'])).toBe('[array:3]')
    expect(clipAuditValue({ id: 1 })).toBe('[object]')
    expect(clipAuditValue(42)).toBe(42)
    expect(clipAuditValue(null)).toBeNull()
  })
})

describe('sanitizeAuditMeta', () => {
  it('redacts PII in nested meta and keeps safe values', () => {
    expect(sanitizeAuditMeta({
      changed: ['phone'],
      patch: { phone: '9999999999', status: 'contacted' },
      ip: '1.2.3.4',
    })).toEqual({
      changed: ['phone'],
      patch: { phone: '[redacted]', status: 'contacted' },
      ip: '1.2.3.4',
    })
  })
})

describe('audit meta readers', () => {
  it('reads a stored diff and IP', () => {
    const meta = { diff: { price: [100, 120] }, ip: '1.2.3.4' }
    expect(auditDiff(meta)).toEqual({ price: [100, 120] })
    expect(auditIp(meta)).toBe('1.2.3.4')
    expect(auditIp({})).toBeNull()
  })

  it('formats missing values for display', () => {
    expect(formatAuditValue(undefined)).toBe('—')
    expect(formatAuditValue(null)).toBe('null')
    expect(formatAuditValue('')).toBe('""')
    expect(formatAuditValue(false)).toBe('false')
  })
})

describe('logAdminAction', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
  })

  it('never throws when the audit insert fails', async () => {
    vi.doMock('@/lib/supabase-server', () => ({
      createAdminSupabaseClient: () => ({
        from: () => ({
          insert: () => {
            throw new Error('audit table unavailable')
          },
        }),
      }),
    }))

    const { logAdminAction } = await import('@/lib/admin-audit-server')
    const request = new Request('https://admin.propcinity.test', {
      headers: { 'x-real-ip': '203.0.113.7' },
    })

    await expect(
      logAdminAction(
        request,
        {
          action: 'project.updated',
          entityType: 'project',
          entityId: 'project-1',
          summary: 'Updated a project',
          diff: { price: [100, 120] },
        },
        { id: null, name: 'Admin' },
      ),
    ).resolves.toBeUndefined()
  })
})
