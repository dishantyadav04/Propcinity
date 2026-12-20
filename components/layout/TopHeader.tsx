'use client';

import { Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { useGuestMode } from "@/hooks/useGuestMode";
import { AUTH_SIGNUP_HREF, GUEST_AI_CHAT_HREF } from "@/lib/auth-links";
import { BrandLogo } from "@/components/brand/BrandLogo";

export default function TopHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { isGuest: isGuestRaw, isChecking } = useGuestMode();
  const isGuest = !isChecking && isGuestRaw;
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  if (
    pathname.startsWith('/admin') ||
    pathname.startsWith('/auth') ||
    pathname === '/onboarding'
  ) return null;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/explore?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchOpen(false);
      setSearchQuery('');
    }
  };

  const navItems = isGuest
    ? [
        { label: 'Explore', href: '/explore' },
        { label: 'AI Chat', href: GUEST_AI_CHAT_HREF },
        { label: 'Compare', href: '/compare' },
        { label: 'Loans', href: '/loans' },
      ]
    : [
        { label: 'Dashboard', href: '/dashboard' },
        { label: 'Explore', href: '/explore' },
        { label: 'AI Chat', href: '/ai-chat' },
        { label: 'Compare', href: '/compare' },
        { label: 'Loans', href: '/loans' },
      ];

  // Hrefs may carry a query string; compare only the path for the active state.
  const isActive = (href: string) => {
    const path = href.split('?')[0];
    return pathname === path || pathname.startsWith(`${path}/`);
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-[var(--border)] bg-[var(--background)]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:gap-4 sm:px-6">
        {/* Brand */}
        <Link
          href={isGuest ? '/' : '/dashboard'}
          aria-label={isGuest ? 'Propcinity home' : 'Propcinity dashboard'}
          className={`flex-shrink-0 items-center ${searchOpen ? 'hidden sm:flex' : 'flex'}`}
        >
          <BrandLogo className="h-[19px] sm:h-[21px]" priority />
        </Link>

        {/* Desktop Nav */}
        <nav
          aria-label="Primary"
          className={`${searchOpen ? 'hidden lg:flex' : 'hidden md:flex'} h-full items-center gap-1`}
        >
          {navItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-full items-center px-3.5 text-sm font-semibold transition-colors duration-150 ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-3.5 right-3.5 h-0.5 bg-[var(--primary)]"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Search + Actions */}
        <div className={`flex min-w-0 items-center gap-2 ${searchOpen ? 'flex-1 sm:flex-none' : ''}`}>
          {searchOpen ? (
            <form onSubmit={handleSearch} className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-none">
              <input
                autoFocus
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setSearchOpen(false);
                }}
                placeholder="Search project, locality, builder..."
                aria-label="Search projects"
                className="min-h-10 min-w-0 flex-1 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:border-[var(--primary-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]/25 sm:w-64 sm:flex-none sm:text-sm"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="flex h-10 w-10 flex-shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          {isGuest ? (
            <Link
              href={AUTH_SIGNUP_HREF}
              className={`inline-flex min-h-10 flex-shrink-0 items-center whitespace-nowrap rounded-[var(--radius-xs)] bg-[var(--surface-dark)] px-4 py-2 text-sm font-semibold text-[var(--text-inverse)] transition-colors duration-150 hover:bg-[var(--primary-strong)] ${searchOpen ? 'hidden sm:inline-flex' : ''}`}
            >
              Sign Up / Login
            </Link>
          ) : (
            <Link
              href="/profile"
              className={`h-10 w-10 flex-shrink-0 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] ${searchOpen ? 'hidden sm:flex' : 'flex'}`}
              aria-label="Profile"
            >
              <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                <circle cx="12" cy="8" r="3.5" />
                <path d="M5 19.5c0-3.866 3.134-7 7-7s7 3.134 7 7" strokeLinecap="round" />
              </svg>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
