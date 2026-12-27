import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SITE_SETTINGS } from '@/lib/site-settings-defaults'
import { siteSettingsPatchSchema } from '@/lib/site-settings-schema'

const isAdminAuthenticated = vi.fn(async () => true)
const logAdminAction = vi.fn(async () => {})
const captureException = vi.fn()

vi.mock('@/lib/admin-auth', () => ({ isAdminAuthenticated }))
vi.mock('@/lib/admin-audit-server', () => ({ logAdminAction }))
vi.mock('@sentry/nextjs', () => ({ captureException }))
vi.mock('@/lib/supabase-server', () => ({
  createAdminSupabaseClient: vi.fn(() => null),
  createStaticSupabaseClient: vi.fn(() => null),
  createServerSupabaseClient: vi.fn(async () => null),
}))

describe('site settings resilience & admin auth', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    isAdminAuthenticated.mockResolvedValue(true)
  })

  it('returns safe defaults when database settings are empty or unavailable', async () => {
    const { getSiteSettings } = await import('@/services/site-settings')
    const settings = await getSiteSettings()
    expect(settings.contact.generalEmail).toBe(DEFAULT_SITE_SETTINGS.contact.generalEmail)
    expect(settings.generalFaqs.length).toBeGreaterThan(0)
    expect(settings.loanFaqs.length).toBeGreaterThan(0)
    expect(settings.legalPages.aboutHtml).toContain('Propcinity')
  })

  it('rejects unauthenticated requests on GET and PUT /api/admin/settings', async () => {
    isAdminAuthenticated.mockResolvedValue(false)
    const { GET, PUT } = await import('@/app/api/admin/settings/route')

    const getRes = await GET(new NextRequest('http://localhost/api/admin/settings'))
    expect(getRes.status).toBe(401)

    const putRes = await PUT(
      new NextRequest('http://localhost/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ contact: DEFAULT_SITE_SETTINGS.contact }),
      }),
    )
    expect(putRes.status).toBe(401)
  })

  it('rejects javascript: social URLs and out-of-range FOIR values', () => {
    expect(
      siteSettingsPatchSchema.safeParse({
        contact: {
          ...DEFAULT_SITE_SETTINGS.contact,
          socialLinks: { ...DEFAULT_SITE_SETTINGS.contact.socialLinks, instagram: 'javascript:alert(1)' },
        },
      }).success,
    ).toBe(false)

    expect(
      siteSettingsPatchSchema.safeParse({
        loanRules: {
          ...DEFAULT_SITE_SETTINGS.loanRules,
          foirByBand: { ...DEFAULT_SITE_SETTINGS.loanRules.foirByBand, excellent: 1.5 },
        },
      }).success,
    ).toBe(false)
  })
})
