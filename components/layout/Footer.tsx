'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCookieConsent } from '@/components/consent/CookieConsentProvider'

// Routes where BottomNav returns null — must be kept in sync with BottomNav.tsx
const NO_BOTTOM_NAV_ROUTES = ['/', '/onboarding', '/privacy-policy', '/terms-and-conditions', '/cookies']

export default function Footer() {
  const pathname = usePathname()
  const year = new Date().getFullYear()
  const { openPreferences } = useCookieConsent()

  if (pathname.startsWith('/admin') || pathname.startsWith('/auth')) return null

  const hasBottomNav =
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
            <div className="flex items-center gap-2.5">
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-5 w-5 shrink-0 text-white">
                <rect x="2.5" y="2.5" width="19" height="19" rx="3" stroke="currentColor" strokeWidth="2" />
                <path d="M8.5 17V7H13.5C15.4 7 16.75 8.15 16.75 9.95C16.75 11.75 15.4 12.9 13.5 12.9H8.5" stroke="var(--primary)" strokeWidth="2.2" strokeLinecap="square" />
                <rect x="14.5" y="14.5" width="3" height="3" fill="var(--primary)" />
              </svg>
              <span
                className="text-lg font-bold tracking-tight text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Propcinity
              </span>
            </div>
            <p className="max-w-xs text-sm leading-relaxed text-[#B8B3A8]">
              Buyer-side real estate decision intelligence for Pune. Zero brokerage, RERA-verified facts, and dedicated advisory.
            </p>
          </div>

          {/* Explore */}
          <div>
            <p className={sectionHeadingClass}>Platform</p>
            <ul className="space-y-2.5">
              <li><Link href="/explore" className={linkClass}>Explore</Link></li>
              <li><Link href="/ai-chat" rel="nofollow" className={linkClass}>AI Chat</Link></li>
              <li><Link href="/compare" className={linkClass}>Compare</Link></li>
              <li><Link href="/loans" className={linkClass}>Loans</Link></li>
              <li><Link href="/blogs" className={linkClass}>Blogs</Link></li>
              <li><Link href="/dashboard" rel="nofollow" className={linkClass}>Dashboard</Link></li>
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
