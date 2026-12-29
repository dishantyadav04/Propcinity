import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { agentSiteUrl, isAgentHost } from '@/lib/agent-host'

const { isAdminAuthenticatedEdge, getAgentSessionEdge } = vi.hoisted(() => ({
  isAdminAuthenticatedEdge: vi.fn(),
  getAgentSessionEdge: vi.fn(),
}))

vi.mock('@/lib/admin-auth-edge', () => ({
  isAdminAuthenticatedEdge,
}))
vi.mock('@/lib/agent-auth-edge', () => ({
  getAgentSessionEdge,
}))

import { proxy } from '@/proxy'

function makeRequest(url: string, host?: string) {
  const parsed = new URL(url)
  return new NextRequest(url, {
    headers: { host: host ?? parsed.host },
  })
}

describe('lib/agent-host', () => {
  it('recognizes production and local agent hosts only', () => {
    expect(isAgentHost('agent.propcinity.in')).toBe(true)
    expect(isAgentHost('AGENT.PROPCINITY.IN:443')).toBe(true)
    expect(isAgentHost('agent.localhost:3000')).toBe(true)
    expect(isAgentHost('propcinity.in')).toBe(false)
    expect(isAgentHost('admin.propcinity.in')).toBe(false)
    expect(isAgentHost('evil-agent.propcinity.in')).toBe(false)
    expect(isAgentHost('agent.propcinity.in.evil.com')).toBe(false)
    expect(isAgentHost('')).toBe(false)
  })

  it('builds absolute agent portal URLs', () => {
    expect(agentSiteUrl('/setup?token=abc')).toMatch(/\/setup\?token=abc$/)
  })
})

describe('proxy agent subdomain routing', () => {
  beforeEach(() => {
    isAdminAuthenticatedEdge.mockReset()
    getAgentSessionEdge.mockReset()
  })

  describe('cross-host isolation', () => {
    it('returns 404 for /agent/* and /api/agent/* on propcinity.in', async () => {
      expect((await proxy(makeRequest('https://propcinity.in/agent'))).status).toBe(404)
      expect((await proxy(makeRequest('https://propcinity.in/agent/loan'))).status).toBe(404)
      expect((await proxy(makeRequest('https://propcinity.in/agent/property'))).status).toBe(404)

      const apiRes = await proxy(makeRequest('https://propcinity.in/api/agent/me'))
      expect(apiRes.status).toBe(404)
      expect(await apiRes.json()).toEqual({ error: 'Not found' })
    })

    it('returns 404 for /agent/* and /api/agent/* on admin.propcinity.in', async () => {
      expect((await proxy(makeRequest('https://admin.propcinity.in/agent/loan'))).status).toBe(404)
      expect((await proxy(makeRequest('https://admin.propcinity.in/api/agent/me'))).status).toBe(404)
    })

    it('returns 404 for /admin/* and /api/admin/* on agent.propcinity.in', async () => {
      expect((await proxy(makeRequest('https://agent.propcinity.in/admin'))).status).toBe(404)
      expect((await proxy(makeRequest('https://agent.propcinity.in/admin/leads'))).status).toBe(404)

      const apiRes = await proxy(makeRequest('https://agent.propcinity.in/api/admin/leads'))
      expect(apiRes.status).toBe(404)
      expect(await apiRes.json()).toEqual({ error: 'Not found' })
    })
  })

  describe('agent subdomain (agent.propcinity.in & agent.localhost)', () => {
    it('blocks crawlers on robots.txt and returns 404 for sitemap.xml', async () => {
      const robots = await proxy(makeRequest('https://agent.propcinity.in/robots.txt'))
      expect(robots.status).toBe(200)
      expect(await robots.text()).toContain('Disallow: /')
      expect(robots.headers.get('x-robots-tag')).toBe('noindex, nofollow')

      const sitemap = await proxy(makeRequest('https://agent.propcinity.in/sitemap.xml'))
      expect(sitemap.status).toBe(404)
    })

    it('allows /login and /setup without a session and rewrites to /agent/*', async () => {
      getAgentSessionEdge.mockResolvedValue(null)

      const loginRes = await proxy(makeRequest('https://agent.propcinity.in/login'))
      expect(loginRes.status).toBe(200)
      expect(loginRes.headers.get('x-middleware-rewrite')).toBe('https://agent.propcinity.in/agent/login')

      const setupRes = await proxy(makeRequest('https://agent.propcinity.in/setup?token=xyz'))
      expect(setupRes.status).toBe(200)
      expect(setupRes.headers.get('x-middleware-rewrite')).toBe(
        'https://agent.propcinity.in/agent/setup?token=xyz',
      )
    })

    it('redirects unauthenticated /loan and /property to /login preserving from', async () => {
      getAgentSessionEdge.mockResolvedValue(null)

      const res = await proxy(makeRequest('https://agent.propcinity.in/loan?tab=callbacks'))
      expect(res.status).toBe(307)
      expect(res.headers.get('location')).toBe(
        'https://agent.propcinity.in/login?from=%2Floan%3Ftab%3Dcallbacks',
      )
    })

    it('enforces vertical role access at the edge for /loan and /property', async () => {
      // Loan-only agent: allowed on /loan, redirected away from /property
      getAgentSessionEdge.mockResolvedValue({
        tokenId: 't1',
        advisorId: 'a1',
        sessionVersion: 1,
        canAccessLoan: true,
        canAccessProperty: false,
      })

      const loanOk = await proxy(makeRequest('https://agent.propcinity.in/loan'))
      expect(loanOk.headers.get('x-middleware-rewrite')).toBe('https://agent.propcinity.in/agent/loan')

      const propBlocked = await proxy(makeRequest('https://agent.propcinity.in/property'))
      expect(propBlocked.status).toBe(307)
      expect(propBlocked.headers.get('location')).toBe('https://agent.propcinity.in/loan')

      // Property-only agent: allowed on /property, redirected away from /loan
      getAgentSessionEdge.mockResolvedValue({
        tokenId: 't2',
        advisorId: 'a2',
        sessionVersion: 1,
        canAccessLoan: false,
        canAccessProperty: true,
      })

      const propOk = await proxy(makeRequest('http://agent.localhost:3000/property'))
      expect(propOk.headers.get('x-middleware-rewrite')).toBe('http://agent.localhost:3000/agent/property')

      const loanBlocked = await proxy(makeRequest('http://agent.localhost:3000/loan'))
      expect(loanBlocked.status).toBe(307)
      expect(loanBlocked.headers.get('location')).toBe('http://agent.localhost:3000/property')
    })

    it('strips legacy /agent prefix with 308 and passes /api/agent/* through', async () => {
      const legacy = await proxy(makeRequest('https://agent.propcinity.in/agent/loan'))
      expect(legacy.status).toBe(308)
      expect(legacy.headers.get('location')).toBe('https://agent.propcinity.in/loan')

      const apiRes = await proxy(makeRequest('https://agent.propcinity.in/api/agent/me'))
      expect(apiRes.status).toBe(200)
      expect(apiRes.headers.get('x-middleware-rewrite')).toBeNull()
      expect(apiRes.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    })
  })
})
