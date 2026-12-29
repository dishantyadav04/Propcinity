'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useSelectedLayoutSegment } from 'next/navigation'
import { useCookieConsent } from '@/components/consent/CookieConsentProvider'
import { BrandLogo } from '@/components/brand/BrandLogo'
import { DEFAULT_CONTACT_SETTINGS, type SiteContactSettings } from '@/lib/site-settings-defaults'

// Routes where BottomNav returns null — must be kept in sync with BottomNav.tsx
const NO_BOTTOM_NAV_ROUTES = ['/onboarding', '/brief', '/privacy-policy', '/terms-and-conditions', '/cookies']

export default function Footer() {
  const pathname = usePathname()
  const topSegment = useSelectedLayoutSegment()
  const year = new Date().getFullYear()
  const { openPreferences } = useCookieConsent()
  const [contact, setContact] = useState<SiteContactSettings>(DEFAULT_CONTACT_SETTINGS)

  useEffect(() => {
    let alive = true
    fetch('/api/site-settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { settings?: { contact?: SiteContactSettings } } | null) => {
        if (alive && d?.settings?.contact) setContact(d.settings.contact)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  if (topSegment === 'admin' || pathname.startsWith('/admin') || pathname.startsWith('/auth')) return null

  const hasBottomNav =
    topSegment !== 'admin' &&
    !pathname.startsWith('/admin') &&
    !pathname.startsWith('/auth') &&
    !NO_BOTTOM_NAV_ROUTES.includes(pathname)

  const linkClass =
    'text-sm text-[#D6D2C9] hover:text-white transition-colors duration-150'

  const sectionHeadingClass =
    'text-xs font-semibold text-[#A39E93] mb-3.5'

  return (
    <footer className="border-t border-white/10 bg-[var(--surface-dark)] text-[var(--text-inverse)]">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid grid-cols-2 gap-10 sm:grid-cols-4">
          {/* Brand */}
          <div className="col-span-2 space-y-3 sm:col-span-1">
            <Link href="/" aria-label="Propcinity home" className="inline-flex items-center">
              <BrandLogo variant="light" className="h-[19px]" />
            </Link>
            <p className="max-w-xs text-sm leading-relaxed text-[#B8B3A8]">
              Buyer-side real estate decision intelligence for Pune. Zero brokerage, RERA-verified facts, and dedicated advisory.
            </p>
            <div className="space-y-1 text-xs text-[#B8B3A8]">
              {contact.generalEmail && (
                <p>
                  <a href={`mailto:${contact.generalEmail}`} className="hover:text-white hover:underline">
                    {contact.generalEmail}
                  </a>
                </p>
              )}
              {contact.phone && (
                <p className="font-mono">
                  <a href={`tel:${contact.phone}`} className="hover:text-white hover:underline">
                    {contact.phone}
                  </a>
                </p>
              )}
              {Object.entries(contact.socialLinks).some(([, url]) => /^https?:\/\//i.test(url)) && (
                <div className="flex flex-wrap gap-3 pt-1">
                  {(['instagram', 'linkedin', 'youtube', 'x'] as const).map((net) => {
                    const url = contact.socialLinks[net]
                    if (!/^https?:\/\//i.test(url)) return null
                    return (
                      <a
                        key={net}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="capitalize text-[#D6D2C9] hover:text-white hover:underline"
                      >
                        {net}
                      </a>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Explore */}
          <div>
            <p className={sectionHeadingClass}>Platform</p>
            <ul className="space-y-2.5">
              <li><Link href="/explore" className={linkClass}>Explore</Link></li>
              <li><Link href="/shortlist" rel="nofollow" className={linkClass}>Shortlist</Link></li>
              <li><Link href="/compare" className={linkClass}>Compare</Link></li>
              <li><Link href="/loans" className={linkClass}>Loans</Link></li>
              <li><Link href="/rera" className={linkClass}>RERA Check</Link></li>
              <li><Link href="/ai-chat" rel="nofollow" className={linkClass}>AI Advisor</Link></li>
              <li><Link href="/blogs" className={linkClass}>Blogs</Link></li>
            </ul>
          </div>

          {/* Company */}
          <div>
            <p className={sectionHeadingClass}>Company</p>
            <ul className="space-y-2.5">
              <li><Link href="/about" className={linkClass}>About</Link></li>
              <li><Link href="/faq" className={linkClass}>FAQ</Link></li>
              <li><Link href="/contact" className={linkClass}>Contact</Link></li>
            </ul>
          </div>

          {/* Legal */}
          <div>
            <p className={sectionHeadingClass}>Legal</p>
            <ul className="space-y-2.5">
              <li><Link href="/privacy-policy" className={linkClass}>Privacy Policy</Link></li>
              <li><Link href="/terms-and-conditions" className={linkClass}>Terms &amp; Conditions</Link></li>
              <li><Link href="/cookies" className={linkClass}>Cookie Policy</Link></li>
              <li>
                <button
                  type="button"
                  onClick={openPreferences}
                  className="cursor-pointer border-none bg-transparent p-0 text-sm text-[#D6D2C9] transition-colors duration-150 hover:text-white"
                >
                  Cookie Preferences
                </button>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom bar — clearance padding only when BottomNav is actually rendered */}
      <div className="border-t border-white/10">
        <div
          className="mx-auto flex max-w-6xl flex-col gap-2 px-4 pt-5 sm:flex-row sm:items-center sm:justify-between sm:px-6 md:py-5"
          style={
            hasBottomNav
              ? {
                  paddingBottom:
                    'calc(var(--bottom-nav-height) + env(safe-area-inset-bottom) + 1rem)',
                }
              : { paddingBottom: '1.25rem' }
          }
        >
          <p className="text-xs text-[#A39E93]">
            &copy; {year} Propcinity. All rights reserved.
          </p>
          <p className="font-mono text-xs text-[#A39E93]">
            Pune · Zero Buyer Brokerage
          </p>
        </div>
      </div>
    </footer>
  )
}
