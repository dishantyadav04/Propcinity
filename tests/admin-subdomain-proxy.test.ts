import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { extractHostname, isAdminHost, publicSiteUrl } from '@/lib/admin-host'

const { isAdminAuthenticatedEdge } = vi.hoisted(() => ({
  isAdminAuthenticatedEdge: vi.fn(),
}))
vi.mock('@/lib/admin-auth-edge', () => ({
  isAdminAuthenticatedEdge,
}))

import { proxy } from '@/proxy'

function makeRequest(url: string, host?: string) {
  const parsed = new URL(url)
  return new NextRequest(url, {
    headers: { host: host ?? parsed.host },
  })
}

describe('lib/admin-host', () => {
  it('recognizes production and local admin hosts only', () => {
    expect(isAdminHost('admin.propcinity.in')).toBe(true)
    expect(isAdminHost('ADMIN.PROPCINITY.IN:443')).toBe(true)
    expect(isAdminHost('admin.localhost:3000')).toBe(true)
    expect(isAdminHost('propcinity.in')).toBe(false)
    expect(isAdminHost('www.propcinity.in')).toBe(false)
    expect(isAdminHost('localhost:3000')).toBe(false)
    expect(isAdminHost('evil-admin.propcinity.in')).toBe(false)
    expect(isAdminHost('admin.propcinity.in.evil.com')).toBe(false)
    expect(isAdminHost('')).toBe(false)
  })

  it('extracts hostnames cleanly across ports and forwarded chains', () => {
    expect(extractHostname('admin.propcinity.in:443, proxy.internal')).toBe('admin.propcinity.in')
    expect(extractHostname('[::1]:3000')).toBe('::1')
  })

  it('builds absolute public site URLs', () => {
    expect(publicSiteUrl('/')).toMatch(/^https?:\/\/.+\/$/)
    expect(publicSiteUrl('/projects/vtp-volare')).toMatch(/\/projects\/vtp-volare$/)
    expect(publicSiteUrl('blogs/pune-guide')).toMatch(/\/blogs\/pune-guide$/)
  })
})

describe('proxy admin subdomain routing', () => {
  beforeEach(() => {
    isAdminAuthenticatedEdge.mockReset()
  })

  describe('public domain (propcinity.in)', () => {
    it('returns 404 for /admin and /admin/*', async () => {
      const rootRes = await proxy(makeRequest('https://propcinity.in/admin'))
      expect(rootRes.status).toBe(404)

      const nestedRes = await proxy(makeRequest('https://propcinity.in/admin/leads'))
      expect(nestedRes.status).toBe(404)

      const loginRes = await proxy(makeRequest('https://propcinity.in/admin/login'))
      expect(loginRes.status).toBe(404)
    })

    it('returns 404 JSON for /api/admin/* on the public domain', async () => {
      const res = await proxy(makeRequest('https://propcinity.in/api/admin/auth'))
      expect(res.status).toBe(404)
      expect(await res.json()).toEqual({ error: 'Not found' })
    })

    it('passes through normal public routes without rewriting', async () => {
      const res = await proxy(makeRequest('https://propcinity.in/explore'))
      expect(res.status).toBe(200)
      expect(res.headers.get('x-middleware-rewrite')).toBeNull()
    })
  })

  describe('admin subdomain (admin.propcinity.in & admin.localhost)', () => {
    it('serves Disallow: / for robots.txt and 404 for sitemap.xml', async () => {
      const robotsRes = await proxy(makeRequest('https://admin.propcinity.in/robots.txt'))
      expect(robotsRes.status).toBe(200)
      expect(await robotsRes.text()).toContain('Disallow: /')
      expect(robotsRes.headers.get('x-robots-tag')).toBe('noindex, nofollow')

      const sitemapRes = await proxy(makeRequest('https://admin.propcinity.in/sitemap.xml'))
      expect(sitemapRes.status).toBe(404)
      expect(sitemapRes.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    })

    it('redirects unauthenticated requests to /login with preserved from query', async () => {
      isAdminAuthenticatedEdge.mockResolvedValue(false)

      const res = await proxy(makeRequest('https://admin.propcinity.in/leads?view=hot'))
      expect(res.status).toBe(307)
      expect(res.headers.get('location')).toBe(
        'https://admin.propcinity.in/login?from=%2Fleads%3Fview%3Dhot',
      )
      expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    })

    it('rewrites /login without requiring authentication', async () => {
      isAdminAuthenticatedEdge.mockResolvedValue(false)

      const res = await proxy(makeRequest('https://admin.propcinity.in/login'))
      expect(res.status).toBe(200)
      expect(res.headers.get('x-middleware-rewrite')).toBe('https://admin.propcinity.in/admin/login')
      expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    })

    it('rewrites authenticated root and nested routes to /admin/*', async () => {
      isAdminAuthenticatedEdge.mockResolvedValue(true)

      const rootRes = await proxy(makeRequest('https://admin.propcinity.in/'))
      expect(rootRes.headers.get('x-middleware-rewrite')).toBe('https://admin.propcinity.in/admin')

      const leadsRes = await proxy(makeRequest('http://admin.localhost:3000/leads?view=all'))
      expect(leadsRes.headers.get('x-middleware-rewrite')).toBe(
        'http://admin.localhost:3000/admin/leads?view=all',
      )
    })

    it('strips legacy /admin prefix on the admin subdomain with 308', async () => {
      const rootRes = await proxy(makeRequest('https://admin.propcinity.in/admin'))
      expect(rootRes.status).toBe(308)
      expect(rootRes.headers.get('location')).toBe('https://admin.propcinity.in/')

      const nestedRes = await proxy(makeRequest('https://admin.propcinity.in/admin/projects/123/edit?tab=media'))
      expect(nestedRes.status).toBe(308)
      expect(nestedRes.headers.get('location')).toBe('https://admin.propcinity.in/projects/123/edit?tab=media')
    })

    it('passes /api/admin/* through on the admin subdomain without rewriting', async () => {
      const res = await proxy(makeRequest('https://admin.propcinity.in/api/admin/auth'))
      expect(res.status).toBe(200)
      expect(res.headers.get('x-middleware-rewrite')).toBeNull()
      expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    })
  })
})
