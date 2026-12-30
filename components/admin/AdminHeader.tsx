'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Bell,
  ChevronRight,
  ExternalLink,
  LogOut,
  Menu,
  Search,
  UserRound,
} from 'lucide-react'
import { useAdminCounts } from '@/hooks/useAdminCounts'
import { useBreadcrumbValue } from '@/components/admin/BreadcrumbLabel'
import ActingAsSelector from '@/components/admin/ActingAsSelector'
import { buildBreadcrumbs } from '@/lib/admin-breadcrumbs'
import { publicSiteUrl } from '@/lib/admin-host'
import ThemeToggle from '@/components/theme/ThemeToggle'

function useDismissOnOutside(ref: React.RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) close()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [ref, open, close])
}

export default function AdminHeader({ onToggleSidebar }: { onToggleSidebar: () => void }) {
  const pathname = usePathname()
  const router = useRouter()
  const counts = useAdminCounts()
  const breadcrumb = useBreadcrumbValue()
  const crumbs = buildBreadcrumbs(pathname, breadcrumb?.label ?? null)

  const [bellOpen, setBellOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const bellRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useDismissOnOutside(bellRef, bellOpen, () => setBellOpen(false))
  useDismissOnOutside(menuRef, menuOpen, () => setMenuOpen(false))

  const signOut = async () => {
    try {
      await fetch('/api/admin/logout', { method: 'POST' })
    } catch {
      // Redirect even if the request fails.
    }
    router.replace('/login')
  }

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 md:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="rounded-[var(--radius-xs)] p-2 text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] md:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </button>

        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex min-w-0 items-center gap-1 text-sm">
            {crumbs.map((crumb, index) => {
              const isLast = index === crumbs.length - 1
              return (
                <li key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1">
                  {index > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--border-strong)]" aria-hidden="true" />}
                  {crumb.href ? (
                    <Link href={crumb.href} className="whitespace-nowrap font-medium text-[var(--text-muted)] transition-colors duration-150 hover:text-[var(--primary-strong)]">
                      {crumb.label}
                    </Link>
                  ) : (
                    <span
                      aria-current={isLast ? 'page' : undefined}
                      className={`truncate font-semibold ${isLast ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}
                    >
                      {crumb.label}
                    </span>
                  )}
                </li>
              )
            })}
          </ol>
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <div className="hidden sm:block">
          <ActingAsSelector compact />
        </div>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('admin:command'))}
          className="inline-flex min-h-9 items-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)]/50 px-2.5 text-sm text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
          aria-label="Search leads, projects and pages"
        >
          <Search className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          <span className="hidden lg:inline">Search</span>
          <kbd className="hidden rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-muted)] lg:inline">Ctrl K</kbd>
        </button>

        <ThemeToggle />

        <div ref={bellRef} className="relative">
          <button
            type="button"
            onClick={() => setBellOpen((value) => !value)}
            aria-label={`Notifications${counts.leadsAttention + counts.unreadContact > 0 ? `, ${counts.leadsAttention + counts.unreadContact} pending` : ''}`}
            aria-expanded={bellOpen}
            aria-haspopup="true"
            className="relative inline-flex min-h-9 min-w-9 items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
          >
            <Bell className="h-4.5 w-4.5" aria-hidden="true" />
            {counts.leadsAttention + counts.unreadContact > 0 && (
              <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--danger)] px-1 font-mono text-[10px] font-bold text-white">
                {counts.leadsAttention + counts.unreadContact > 99 ? '99+' : counts.leadsAttention + counts.unreadContact}
              </span>
            )}
          </button>

          {bellOpen && (
            <div className="fixed inset-x-3 top-[3.75rem] z-50 overflow-hidden rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-72">
              <p className="border-b border-[var(--border)] bg-[var(--surface-raised)]/50 px-4 py-2.5 text-xs font-semibold text-[var(--text-secondary)]">
                Needs attention
              </p>
              <button
                type="button"
                onClick={() => { setBellOpen(false); router.push('/leads?view=custom&status=new') }}
                className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm transition-colors duration-150 hover:bg-[var(--surface-raised)]"
              >
                <span className="font-medium text-[var(--text-primary)]">New leads</span>
                <span className="rounded-[var(--radius-xs)] bg-[var(--danger-light)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--danger)]">
                  {counts.leadsNew}
                </span>
              </button>
              <button
                type="button"
                onClick={() => { setBellOpen(false); router.push('/leads?view=overdue&followUp=overdue') }}
                className="flex w-full items-center justify-between gap-2 border-t border-[var(--border)] px-4 py-3 text-left text-sm transition-colors duration-150 hover:bg-[var(--surface-raised)]"
              >
                <span className="font-medium text-[var(--text-primary)]">Overdue follow-ups</span>
                <span className="rounded-[var(--radius-xs)] bg-[var(--danger-light)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--danger)]">
                  {counts.leadsOverdue}
                </span>
              </button>
              <Link
                href="/contact"
                onClick={() => setBellOpen(false)}
                className="flex items-center justify-between gap-2 border-t border-[var(--border)] px-4 py-3 text-sm transition-colors duration-150 hover:bg-[var(--surface-raised)]"
              >
                <span className="font-medium text-[var(--text-primary)]">Unread contact messages</span>
                <span className="rounded-[var(--radius-xs)] bg-[var(--primary-light)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--primary-strong)]">
                  {counts.unreadContact}
                </span>
              </Link>
            </div>
          )}
        </div>

        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((value) => !value)}
            aria-label="Account menu"
            aria-expanded={menuOpen}
            aria-haspopup="true"
            className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--border-strong)]"
          >
            <UserRound className="h-4 w-4" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-11 z-50 w-52 overflow-hidden rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)]">
              <div className="border-b border-[var(--border)] bg-[var(--surface-raised)]/40 px-4 py-3">
                <p className="text-sm font-bold text-[var(--text-primary)]">Admin</p>
                <p className="text-xs text-[var(--text-muted)]">Shared admin session</p>
              </div>
              <a
                href={publicSiteUrl('/')}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                View live site
              </a>
              <button
                type="button"
                onClick={signOut}
                className="flex w-full items-center gap-2 border-t border-[var(--border)] px-4 py-2.5 text-left text-sm font-semibold text-[var(--danger)] transition-colors duration-150 hover:bg-[var(--danger-light)]"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
