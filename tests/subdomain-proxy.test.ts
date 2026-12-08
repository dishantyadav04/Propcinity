import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mockIsAdminAuthenticatedEdge = vi.fn()

vi.mock('@/lib/admin-auth-edge', () => ({
  isAdminAuthenticatedEdge: (req: NextRequest) => mockIsAdminAuthenticatedEdge(req),
}))

import { proxy } from '@/proxy'

describe('Admin & Advisor subdomain routing in proxy.ts', () => {
  const origAdminHost = process.env.ADMIN_HOST
  const origAdvisorHost = process.env.ADVISOR_HOST

  beforeEach(() => {
    vi.clearAllMocks()
    process.env.ADMIN_HOST = 'admin.propcinity.in'
    process.env.ADVISOR_HOST = 'advisor.propcinity.in'
  })

  afterEach(() => {
    if (origAdminHost === undefined) delete process.env.ADMIN_HOST
    else process.env.ADMIN_HOST = origAdminHost

    if (origAdvisorHost === undefined) delete process.env.ADVISOR_HOST
    else process.env.ADVISOR_HOST = origAdvisorHost
  })

  it('redirects unauthenticated requests on admin.propcinity.in to /login with noindex & no-store', async () => {
    mockIsAdminAuthenticatedEdge.mockResolvedValue(false)

    const req = new NextRequest('https://admin.propcinity.in/leads', {
      headers: { host: 'admin.propcinity.in' },
    })
    const res = await proxy(req)

    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('https://admin.propcinity.in/login?from=%2Fadmin%2Fleads')
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  it('rewrites admin.propcinity.in/login to /admin/login without requiring session', async () => {
    mockIsAdminAuthenticatedEdge.mockResolvedValue(false)

    const req = new NextRequest('https://admin.propcinity.in/login', {
      headers: { host: 'admin.propcinity.in' },
    })
    const res = await proxy(req)

    expect(res.status).toBe(200)
    expect(res.headers.get('x-middleware-rewrite')).toBe('https://admin.propcinity.in/admin/login')
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  it('rewrites authenticated requests on admin.propcinity.in/leads to /admin/leads', async () => {
    mockIsAdminAuthenticatedEdge.mockResolvedValue(true)

    const req = new NextRequest('https://admin.propcinity.in/leads', {
      headers: { host: 'admin.propcinity.in' },
    })
    const res = await proxy(req)

    expect(res.status).toBe(200)
    expect(res.headers.get('x-middleware-rewrite')).toBe('https://admin.propcinity.in/admin/leads')
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  it('rewrites authenticated root on admin.propcinity.in/ to /admin', async () => {
    mockIsAdminAuthenticatedEdge.mockResolvedValue(true)

    const req = new NextRequest('https://admin.propcinity.in/', {
      headers: { host: 'admin.propcinity.in' },
    })
    const res = await proxy(req)

    expect(res.status).toBe(200)
    expect(res.headers.get('x-middleware-rewrite')).toBe('https://admin.propcinity.in/admin')
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
  })

  it('rewrites advisor.propcinity.in/cases to /advisor/cases with noindex & no-store', async () => {
    const req = new NextRequest('https://advisor.propcinity.in/cases', {
      headers: { host: 'advisor.propcinity.in' },
    })
    const res = await proxy(req)

    expect(res.status).toBe(200)
    expect(res.headers.get('x-middleware-rewrite')).toBe('https://advisor.propcinity.in/advisor/cases')
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })
})
