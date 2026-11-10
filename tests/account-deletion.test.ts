import { describe, expect, it, vi } from 'vitest'
import { buildPostHogDistinctIds, deletePostHogPerson } from '@/lib/posthog-delete'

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
