'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCookieConsent } from '@/components/consent/CookieConsentProvider'

const NO_BOTTOM_NAV_ROUTES = ['/onboarding', '/start', '/privacy-policy', '/terms-and-conditions', '/cookies']

export default function Footer() {
  const pathname = usePathname()
  const year = new Date().getFullYear()
  const { openPreferences } = useCookieConsent()

  if (
    pathname.startsWith('/admin') ||
    pathname.startsWith('/advisor') ||
    pathname.startsWith('/auth') ||
    pathname === '/start'
  ) {
    return null
  }

  const hasBottomNav = !NO_BOTTOM_NAV_ROUTES.includes(pathname)

  const linkClass =
    'text-sm text-[var(--text-secondary)] hover:text-[var(--primary)] transition-colors'

  const sectionHeadingClass =
    'text-xs font-bold uppercase tracking-[0.15em] text-[var(--text-muted)] mb-3'

  return (
    <footer className="border-t border-[var(--border)] bg-[var(--surface)]">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          <div className="col-span-2 sm:col-span-1">
            <span
              className="text-lg font-black tracking-tight text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Prop<span className="text-[var(--primary)]">cinity</span>
            </span>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
              Pune home-buying consulting. Free for buyers. Same advice whichever project you pick.
            </p>
          </div>

          <div>
            <p className={sectionHeadingClass}>Consulting</p>
            <ul className="space-y-2">
              <li><Link href="/how-it-works" className={linkClass}>How it works</Link></li>
              <li><Link href="/services" className={linkClass}>Services</Link></li>
              <li><Link href="/advisors" className={linkClass}>Advisors</Link></li>
              <li><Link href="/tools" className={linkClass}>Calculators</Link></li>
              <li><Link href="/guides" className={linkClass}>Guides</Link></li>
            </ul>
          </div>

          <div>
            <p className={sectionHeadingClass}>Company</p>
            <ul className="space-y-2">
              <li><Link href="/trust" className={linkClass}>Trust Charter</Link></li>
              <li><Link href="/about" className={linkClass}>About</Link></li>
              <li><Link href="/faq" className={linkClass}>FAQ</Link></li>
              <li><Link href="/contact" className={linkClass}>Contact</Link></li>
            </ul>
          </div>

          <div>
            <p className={sectionHeadingClass}>Legal</p>
            <ul className="space-y-2">
              <li><Link href="/privacy-policy" className={linkClass}>Privacy Policy</Link></li>
              <li><Link href="/terms-and-conditions" className={linkClass}>Terms &amp; Conditions</Link></li>
              <li><Link href="/cookies" className={linkClass}>Cookie Policy</Link></li>
              <li>
                <button
                  onClick={openPreferences}
                  className="cursor-pointer border-none bg-transparent p-0 text-sm text-[var(--text-secondary)] transition-colors hover:text-[var(--primary)]"
                >
                  Cookie Preferences
                </button>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="border-t border-[var(--border)]">
        <div
          className="mx-auto max-w-6xl px-6 pt-4 md:py-4"
          style={
            hasBottomNav
              ? { paddingBottom: 'calc(var(--bottom-nav-height) + env(safe-area-inset-bottom) + 1rem)' }
              : { paddingBottom: '1rem' }
          }
        >
          <p className="text-xs text-[var(--text-muted)]">
            &copy; {year} Propcinity Consulting. All rights reserved. Financial calculators provide estimates, not legal or tax advice.
          </p>
        </div>
      </div>
    </footer>
  )
}
