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

const SEGMENT_LABELS: Record<string, string> = {
  projects: 'Projects',
  builders: 'Builders',
  blogs: 'Blogs',
  leads: 'Leads',
  contact: 'Contact',
  users: 'Users',
  settings: 'Settings',
  activity: 'Activity',
  new: 'New',
  edit: 'Edit',
}

type Crumb = { label: string; href?: string }

function buildBreadcrumbs(pathname: string, detailLabel: string | null): Crumb[] {
  const crumbs: Crumb[] = [{ label: 'Admin', href: '/admin' }]
  const segments = pathname.split('/').filter(Boolean).slice(1)

  if (segments.length === 0) {
    crumbs.push({ label: 'Overview' })
    return crumbs
  }

  let path = '/admin'
  segments.forEach((segment, index) => {
    path += `/${segment}`
    const known = SEGMENT_LABELS[segment]
    const isLast = index === segments.length - 1

    if (known) {
      crumbs.push({ label: known, href: isLast ? undefined : path })
      return
    }

    // Unknown segment is a record id. Only the record-provided label is useful.
    crumbs.push({ label: detailLabel ?? 'Detail' })
  })

  return crumbs
}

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
    router.replace('/admin/login')
  }

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 md:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <button
          onClick={onToggleSidebar}
          className="rounded-lg p-2 text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] md:hidden"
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
                    <Link href={crumb.href} className="whitespace-nowrap font-semibold text-[var(--text-muted)] hover:text-[var(--primary)]">
                      {crumb.label}
                    </Link>
                  ) : (
                    <span
                      aria-current={isLast ? 'page' : undefined}
                      className={`truncate font-bold ${isLast ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}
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
          className="inline-flex min-h-9 items-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border)] px-2.5 text-sm text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          aria-label="Search leads, projects and pages"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span className="hidden lg:inline">Search</span>
          <kbd className="hidden rounded border border-[var(--border)] px-1.5 py-0.5 text-[10px] font-bold lg:inline">Ctrl K</kbd>
        </button>

        <div ref={bellRef} className="relative">
          <button
            type="button"
            onClick={() => setBellOpen((value) => !value)}
            aria-label={`Notifications${counts.leadsAttention + counts.unreadContact > 0 ? `, ${counts.leadsAttention + counts.unreadContact} pending` : ''}`}
            aria-expanded={bellOpen}
            aria-haspopup="true"
            className="relative inline-flex min-h-9 min-w-9 items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {counts.leadsAttention + counts.unreadContact > 0 && (
              <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[9px] font-black text-white">
                {counts.leadsAttention + counts.unreadContact > 99 ? '99+' : counts.leadsAttention + counts.unreadContact}
              </span>
            )}
          </button>

          {bellOpen && (
            <div className="fixed inset-x-3 top-[3.75rem] z-50 overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-lg)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-72">
              <p className="border-b border-[var(--border)] px-4 py-2.5 text-[10px] font-black uppercase tracking-widest text-[var(--text-muted)]">
                Needs attention
              </p>
              <button
                type="button"
                onClick={() => { setBellOpen(false); router.push('/admin/leads?view=custom&status=new') }}
                className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm hover:bg-[var(--surface-raised)]"
              >
                <span className="font-semibold text-[var(--text-primary)]">New leads</span>
                <span className="rounded-full bg-[var(--danger-light)] px-2 py-0.5 text-xs font-black text-[var(--danger)]">
                  {counts.leadsNew}
                </span>
              </button>
              <button
                type="button"
                onClick={() => { setBellOpen(false); router.push('/admin/leads?view=overdue&followUp=overdue') }}
                className="flex w-full items-center justify-between gap-2 border-t border-[var(--border)] px-4 py-3 text-left text-sm hover:bg-[var(--surface-raised)]"
              >
                <span className="font-semibold text-[var(--text-primary)]">Overdue follow-ups</span>
                <span className="rounded-full bg-[var(--danger-light)] px-2 py-0.5 text-xs font-black text-[var(--danger)]">
                  {counts.leadsOverdue}
                </span>
              </button>
              <Link
                href="/admin/contact"
                onClick={() => setBellOpen(false)}
                className="flex items-center justify-between gap-2 border-t border-[var(--border)] px-4 py-3 text-sm hover:bg-[var(--surface-raised)]"
              >
                <span className="font-semibold text-[var(--text-primary)]">Unread contact messages</span>
                <span className="rounded-full bg-[var(--primary-light)] px-2 py-0.5 text-xs font-black text-[var(--primary-strong)]">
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
            className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-full bg-[var(--primary-light)] text-[var(--primary-strong)] hover:opacity-80"
          >
            <UserRound className="h-4 w-4" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-11 z-50 w-52 overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-lg)]">
              <div className="border-b border-[var(--border)] px-4 py-3">
                <p className="text-sm font-bold text-[var(--text-primary)]">Admin</p>
                <p className="text-xs text-[var(--text-muted)]">Shared admin session</p>
              </div>
              <Link
                href="/"
                target="_blank"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                View live site
              </Link>
              <button
                type="button"
                onClick={signOut}
                className="flex w-full items-center gap-2 border-t border-[var(--border)] px-4 py-2.5 text-left text-sm font-semibold text-[var(--danger)] hover:bg-[var(--danger-light)]"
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
