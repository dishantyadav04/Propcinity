'use client'

import { Menu, Search, X } from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useState } from 'react'
import { useGuestMode } from '@/hooks/useGuestMode'
import { AUTH_SIGNUP_HREF, GUEST_AI_CHAT_HREF } from '@/lib/auth-links'
import { FLAGS } from '@/lib/feature-flags'

const CONSULTING_NAV_ITEMS = [
  { label: 'How it works', href: '/how-it-works' },
  { label: 'Services', href: '/services' },
  { label: 'Locations', href: '/locations/pune/baner' },
  { label: 'Tools', href: '/tools' },
  { label: 'Guides', href: '/guides' },
  { label: 'Advisors', href: '/advisors' },
]

export default function TopHeader() {
  const pathname = usePathname()
  const router = useRouter()
  const { isGuest: isGuestRaw, isChecking } = useGuestMode()
  const isGuest = !isChecking && isGuestRaw
  const [searchOpen, setSearchOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  if (
    pathname.startsWith('/admin') ||
    pathname.startsWith('/advisor') ||
    pathname.startsWith('/auth') ||
    pathname === '/onboarding' ||
    pathname === '/start'
  ) {
    return null
  }

  const useConsultingNav =
    FLAGS.consulting_shell ||
    pathname.startsWith('/how-it-works') ||
    pathname.startsWith('/services') ||
    pathname.startsWith('/trust') ||
    pathname.startsWith('/tools') ||
    pathname.startsWith('/guides') ||
    pathname.startsWith('/advisors') ||
    pathname.startsWith('/shortlist') ||
    pathname.startsWith('/decision-room') ||
    pathname.startsWith('/case')

  const isActive = (href: string) => {
    const path = href.split('?')[0]
    return pathname === path || pathname.startsWith(`${path}/`)
  }

  if (useConsultingNav) {
    return (
      <header className="fixed top-0 left-0 right-0 z-50 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/"
            aria-label="Propcinity home"
            className="flex flex-shrink-0 items-center"
          >
            <span
              className="text-xl font-black tracking-tight text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Prop<span className="text-[var(--primary)]">cinity</span>
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
            {CONSULTING_NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? 'page' : undefined}
                className={`rounded-[var(--radius-xs)] px-3 py-2 text-sm font-semibold transition-colors ${
                  isActive(item.href)
                    ? 'bg-[var(--primary-light)] text-[var(--primary-strong)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/start"
              className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-4 text-xs font-bold text-white shadow-[var(--shadow-primary)] transition-opacity hover:opacity-90 sm:text-sm"
            >
              Start my decision profile
            </Link>
            {!isGuest && (
              <Link
                href="/case"
                className="hidden min-h-10 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-strong)] px-3 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--surface-raised)] sm:inline-flex"
              >
                My Case
              </Link>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-[var(--border)] bg-[var(--surface)] px-4 py-4 lg:hidden"
          >
            <div className="grid grid-cols-2 gap-2">
              {CONSULTING_NAV_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`rounded-[var(--radius-xs)] px-3 py-2.5 text-sm font-semibold ${
                    isActive(item.href)
                      ? 'bg-[var(--primary-light)] text-[var(--primary-strong)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]'
                  }`}
                >
                  {item.label}
                </Link>
              ))}
              <Link
                href="/trust"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-[var(--radius-xs)] px-3 py-2.5 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
              >
                Trust charter
              </Link>
              <Link
                href={isGuest ? AUTH_SIGNUP_HREF : '/profile'}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-[var(--radius-xs)] px-3 py-2.5 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
              >
                {isGuest ? 'Sign in' : 'Profile'}
              </Link>
            </div>
          </nav>
        )}
      </header>
    )
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (searchQuery.trim()) {
      router.push(`/explore?q=${encodeURIComponent(searchQuery.trim())}`)
      setSearchOpen(false)
      setSearchQuery('')
    }
  }

  const navItems = isGuest
    ? [
        { label: 'Explore', href: '/explore' },
        { label: 'AI Chat', href: GUEST_AI_CHAT_HREF },
        { label: 'Compare', href: '/compare' },
      ]
    : [
        { label: 'Dashboard', href: '/dashboard' },
        { label: 'Explore', href: '/explore' },
        { label: 'AI Chat', href: '/ai-chat' },
        { label: 'Compare', href: '/compare' },
      ]

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:gap-4 sm:px-6">
        <Link
          href={isGuest ? '/' : '/dashboard'}
          aria-label={isGuest ? 'Propcinity home' : 'Propcinity dashboard'}
          className={`flex-shrink-0 items-center ${searchOpen ? 'hidden sm:flex' : 'flex'}`}
        >
          <span
            className="text-xl font-black tracking-tight text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Prop<span className="text-[var(--primary)]">cinity</span>
          </span>
        </Link>

        <nav className={`${searchOpen ? 'hidden lg:flex' : 'hidden md:flex'} items-center gap-1`}>
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? 'page' : undefined}
              className={`rounded-[var(--radius-xs)] px-4 py-2 text-sm font-semibold transition-colors ${
                isActive(item.href)
                  ? 'bg-[var(--primary-light)] text-[var(--primary-strong)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className={`flex min-w-0 items-center gap-2 ${searchOpen ? 'flex-1 sm:flex-none' : ''}`}>
          {searchOpen ? (
            <form onSubmit={handleSearch} className="flex min-w-0 flex-1 items-center gap-1 sm:flex-none">
              <input
                autoFocus
                type="text"
                enterKeyHint="search"
                autoComplete="off"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setSearchOpen(false)
                }}
                placeholder="Search projects..."
                aria-label="Search projects"
                className="min-w-0 flex-1 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface-raised)] px-3 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] sm:w-64 sm:flex-none sm:py-1.5 sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="flex-shrink-0 p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <button
              onClick={() => setSearchOpen(true)}
              aria-label="Search"
              className="rounded-[var(--radius-xs)] p-2 text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
            >
              <Search className="h-5 w-5" />
            </button>
          )}
          {isGuest ? (
            <Link
              href={AUTH_SIGNUP_HREF}
              className={`flex-shrink-0 whitespace-nowrap rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-sm font-bold text-white shadow-[var(--shadow-primary)] transition-opacity hover:opacity-90 ${searchOpen ? 'hidden sm:inline-block' : ''}`}
            >
              Sign Up / Login
            </Link>
          ) : (
            <Link
              href="/profile"
              className={`h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-[var(--primary)] shadow-sm transition-opacity hover:opacity-90 ${searchOpen ? 'hidden sm:flex' : 'flex'}`}
              aria-label="Profile"
            >
              <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5 text-white" stroke="currentColor" strokeWidth={2}>
                <circle cx="12" cy="7" r="3.5" />
                <path d="M4 20c0-4.418 3.582-8 8-8s8 3.582 8 8" strokeLinecap="round" />
              </svg>
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
