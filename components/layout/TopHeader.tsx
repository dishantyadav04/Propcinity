'use client';

import { Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { useGuestMode } from "@/hooks/useGuestMode";
import { AUTH_SIGNUP_HREF, GUEST_AI_CHAT_HREF } from "@/lib/auth-links";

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
    <header className="fixed top-0 left-0 right-0 z-50 bg-[var(--surface)]/95 backdrop-blur-xl border-b border-[var(--border)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-4">

        {/* Logo */}
        <Link href={isGuest ? '/' : '/dashboard'} aria-label={isGuest ? 'Propcinity home' : 'Propcinity dashboard'} className={`items-center flex-shrink-0 ${searchOpen ? 'hidden sm:flex' : 'flex'}`}>
          <span className="text-xl font-black text-[var(--text-primary)] tracking-tight"
            style={{ fontFamily: 'var(--font-display)' }}>
            Prop<span className="text-[var(--primary)]">cinity</span>
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className={`${searchOpen ? 'hidden lg:flex' : 'hidden md:flex'} items-center gap-1`}>
          {navItems.map(item => (
            <Link key={item.href} href={item.href}
              aria-current={isActive(item.href) ? 'page' : undefined}
              className={`px-4 py-2 rounded-[var(--radius-xs)] text-sm font-semibold transition-colors ${
                isActive(item.href)
                  ? 'bg-[var(--primary-light)] text-[var(--primary-strong)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-raised)]'
              }`}>
              {item.label}
            </Link>
          ))}
        </nav>

        {/* Search + Actions */}
        <div className={`flex items-center gap-2 min-w-0 ${searchOpen ? 'flex-1 sm:flex-none' : ''}`}>
          {searchOpen ? (
            <form onSubmit={handleSearch} className="flex items-center gap-1 flex-1 min-w-0 sm:flex-none">
              <input
                autoFocus
                type="text"
                enterKeyHint="search"
                autoComplete="off"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                onKeyDown={e => { if (e.key === 'Escape') setSearchOpen(false); }}
                placeholder="Search projects..."
                aria-label="Search projects"
                className="flex-1 min-w-0 sm:flex-none sm:w-64 px-3 py-2 sm:py-1.5 text-base sm:text-sm bg-[var(--surface-raised)] border border-[var(--border-strong)] rounded-[var(--radius-xs)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus:border-[var(--primary)]"
              />
              <button type="button" onClick={() => setSearchOpen(false)} aria-label="Close search"
                className="p-2 flex-shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                <X className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <button onClick={() => setSearchOpen(true)} aria-label="Search"
              className="p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-raised)] rounded-[var(--radius-xs)] transition-colors">
              <Search className="w-5 h-5" />
            </button>
          )}
          {isGuest ? (
            <Link
              href={AUTH_SIGNUP_HREF}
              className={`px-4 py-2 flex-shrink-0 whitespace-nowrap bg-[var(--primary-strong)] text-white text-sm font-bold rounded-[var(--radius-xs)] hover:opacity-90 transition-opacity shadow-[var(--shadow-primary)] ${searchOpen ? 'hidden sm:inline-block' : ''}`}
            >
              Sign Up / Login
            </Link>
          ) : (
            <Link
              href="/profile"
              className={`w-9 h-9 flex-shrink-0 rounded-full bg-[var(--primary)] items-center justify-center hover:opacity-90 transition-opacity shadow-sm ${searchOpen ? 'hidden sm:flex' : 'flex'}`}
              aria-label="Profile"
            >
              <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5 text-white" stroke="currentColor" strokeWidth={2}>
                <circle cx="12" cy="7" r="3.5" />
                <path d="M4 20c0-4.418 3.582-8 8-8s8 3.582 8 8" strokeLinecap="round" />
              </svg>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
