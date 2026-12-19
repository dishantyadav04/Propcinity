import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { buildPostHogDistinctIds, deletePostHogPerson } from '@/lib/posthog-delete'
import { deleteAccount } from '@/lib/account-deletion'

describe('buildPostHogDistinctIds', () => {
  it('keeps the user id and dedupes known emails', () => {
    expect(buildPostHogDistinctIds('user-1', ['a@example.com', 'a@example.com', null, '  ']))
      .toEqual(['user-1', 'a@example.com'])
  })

  it('still returns the user id when no email exists', () => {
    expect(buildPostHogDistinctIds('user-1', [undefined])).toEqual(['user-1'])
  })
})

describe('deletePostHogPerson', () => {
  it('skips when the personal API key or project id is missing', async () => {
    const fetchImpl = vi.fn()
    const result = await deletePostHogPerson(['user-1'], {
      apiKey: '',
      projectId: '',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })

    expect(result).toEqual({ ok: false, skipped: true })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('posts distinct ids to the bulk-delete endpoint', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 202 }))
    const result = await deletePostHogPerson(['user-1', 'a@example.com'], {
      apiKey: 'key',
      projectId: '42',
      host: 'https://ph.example.com/',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })

    expect(result).toEqual({ ok: true })
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://ph.example.com/api/projects/42/persons/bulk_delete/')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toMatchObject({
      distinct_ids: ['user-1', 'a@example.com'],
      delete_events: true,
      delete_recordings: true,
    })
  })

  it('reports a non-2xx response without throwing', async () => {
    const fetchImpl = vi.fn(async () => new Response('nope', { status: 500 }))
    const result = await deletePostHogPerson(['user-1'], {
      apiKey: 'key',
      projectId: '42',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    })

    expect(result.ok).toBe(false)
    if (!result.ok && !result.skipped) expect(result.error).toContain('500')
  })
})

describe('deleteAccount', () => {
  it('clears finance_snapshot and finance_consent_at on leads before running delete_user_data', async () => {
    const leadsEq = vi.fn(async () => ({ error: null }))
    const leadsUpdate = vi.fn(() => ({ eq: leadsEq }))
    const profileMaybeSingle = vi.fn(async () => ({ data: { email: 'buyer@example.com' } }))
    const profileEq = vi.fn(() => ({ maybeSingle: profileMaybeSingle }))
    const profileSelect = vi.fn(() => ({ eq: profileEq }))
    const rpc = vi.fn(async () => ({ data: { leads_anonymized: 2 }, error: null }))
    const deleteUser = vi.fn(async () => ({ error: null }))

    const admin = {
      from: vi.fn((table: string) => {
        if (table === 'user_profiles') return { select: profileSelect }
        if (table === 'leads') return { update: leadsUpdate }
        throw new Error(`Unexpected table ${table}`)
      }),
      rpc,
      auth: { admin: { deleteUser } },
    } as unknown as SupabaseClient

    const res = await deleteAccount(admin, 'user-123')

    expect(leadsUpdate).toHaveBeenCalledWith({ finance_snapshot: null, finance_consent_at: null })
    expect(leadsEq).toHaveBeenCalledWith('user_id', 'user-123')
    expect(rpc).toHaveBeenCalledWith('delete_user_data', { target_user_id: 'user-123' })
    expect(deleteUser).toHaveBeenCalledWith('user-123')
    expect(res.leadsAnonymized).toBe(2)
  })
})
