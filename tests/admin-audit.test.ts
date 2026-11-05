import { describe, expect, it } from 'vitest'
import {
  auditActionTone,
  auditActionVerb,
  auditEntityHref,
  auditEntityLabel,
  auditQuerySchema,
  auditSearchTerm,
} from '@/lib/admin-audit'

describe('auditQuerySchema', () => {
  it('fills safe paging defaults for an empty query', () => {
    const parsed = auditQuerySchema.parse({})
    expect(parsed.page).toBe(1)
    expect(parsed.limit).toBe(25)
    expect(parsed.entity).toBeUndefined()
    expect(parsed.actor).toBeUndefined()
    expect(parsed.q).toBeUndefined()
  })

  it('coerces paging and accepts the unattributed actor sentinel', () => {
    const parsed = auditQuerySchema.parse({ page: '3', limit: '50', actor: 'none' })
    expect(parsed.page).toBe(3)
    expect(parsed.limit).toBe(50)
    expect(parsed.actor).toBe('none')
  })

  it('rejects invalid entity filters and oversized limits', () => {
    expect(auditQuerySchema.safeParse({ entity: 'password' }).success).toBe(false)
    expect(auditQuerySchema.safeParse({ limit: '500' }).success).toBe(false)
  })
})

describe('audit helpers', () => {
  it('turns action keys into readable verbs and tones', () => {
    expect(auditActionVerb('lead.bulk_updated')).toBe('bulk updated')
    expect(auditActionTone('project.deleted')).toBe('danger')
    expect(auditActionTone('builder.created')).toBe('success')
    expect(auditActionTone('blog.status_changed')).toBe('neutral')
  })

  it('labels entity types and falls back for unknown ones', () => {
    expect(auditEntityLabel('lead')).toBe('Lead')
    expect(auditEntityLabel('something_else')).toBe('Record')
  })

  it('deep-links leads and leaves other records unlinked', () => {
    expect(auditEntityHref('lead', 'abc-123')).toBe('/admin/leads?view=all&scope=all&lead=abc-123')
    expect(auditEntityHref('blog', 'abc-123')).toBeNull()
    expect(auditEntityHref('lead', null)).toBeNull()
  })

  it('strips PostgREST syntax characters from search terms', () => {
    expect(auditSearchTerm(' status, changed (hot) ')).toBe('status changed hot')
    expect(auditSearchTerm('100%')).toBe('100')
    expect(auditSearchTerm('   ')).toBe('')
  })
})
