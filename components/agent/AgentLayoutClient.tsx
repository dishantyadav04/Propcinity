'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSelectedLayoutSegment } from 'next/navigation'
import {
  Building2,
  ExternalLink,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'
import { AgentProvider, useAgent } from '@/components/agent/AgentContext'
import { publicSiteUrl } from '@/lib/admin-host'
import { cn } from '@/lib/utils'

function normalizeAgentPath(pathname: string): string {
  if (pathname === '/agent') return '/'
  if (pathname.startsWith('/agent/')) return pathname.slice('/agent'.length)
  return pathname
}

function AgentShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { agent, summary } = useAgent()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const currentPath = normalizeAgentPath(pathname)

  const navItems = [
    {
      label: 'Overview',
      href: '/',
      icon: LayoutDashboard,
      visible: true,
      badge: 0,
    },
    {
      label: 'Loan Desk',
      href: '/loan',
      icon: Landmark,
      visible: Boolean(agent?.canAccessLoan),
      badge:
        (summary?.loan?.openApplications ?? 0) + (summary?.loan?.activeCallbacks ?? 0),
    },
    {
      label: 'Property Desk',
      href: '/property',
      icon: Building2,
      visible: Boolean(agent?.canAccessProperty),
      badge: summary?.property?.active ?? 0,
    },
  ].filter((item) => item.visible)

  const isActive = (href: string) =>
    href === '/'
      ? currentPath === '/'
      : currentPath === href || currentPath.startsWith(`${href}/`)

  const signOut = async () => {
    try {
      await fetch('/api/agent/auth/logout', { method: 'POST', credentials: 'include' })
    } catch {
      // Redirect regardless
    }
    router.replace('/login')
  }

  const renderSidebarBody = (onNav?: () => void) => (
    <>
      <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
        <Link href="/" onClick={onNav} className="space-y-0.5 leading-tight text-white">
          <BrandLogo variant="light" className="h-[15px]" priority />
          <span className="block text-[11px] font-medium text-white/50">Agent Portal</span>
        </Link>
        {onNav && (
          <button
            type="button"
            onClick={onNav}
            aria-label="Close navigation"
            className="rounded-[var(--radius-xs)] p-1.5 text-white/55 hover:bg-white/10 hover:text-white md:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4" aria-label="Agent navigation">
        <p className="mb-2 px-2.5 text-xs font-semibold text-white/45">Workspaces</p>
        {navItems.map((item) => {
          const active = isActive(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNav}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex items-center gap-2.5 rounded-[var(--radius-xs)] px-2.5 py-2 text-sm font-medium transition-colors duration-150',
                active
                  ? 'bg-white/[0.12] font-semibold text-white'
                  : 'text-white/65 hover:bg-white/[0.06] hover:text-white',
              )}
            >
              {active && (
                <span
                  className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-[var(--primary)]"
                  aria-hidden="true"
                />
              )}
              <item.icon
                className={cn('h-4 w-4 shrink-0', active ? 'text-[var(--primary)]' : 'text-white/55')}
                aria-hidden="true"
              />
              <span className="truncate">{item.label}</span>
              {item.badge > 0 && (
                <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none text-white">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </Link>
          )
        })}
      </nav>

      <div className="space-y-2 border-t border-white/10 p-3">
        {agent && (
          <div className="rounded-[var(--radius-xs)] bg-white/[0.06] px-3 py-2.5">
            <p className="truncate text-xs font-semibold text-white">{agent.name}</p>
            <p className="truncate text-[11px] text-white/55">{agent.email}</p>
            <div className="mt-2 flex flex-wrap items-center gap-1">
              {agent.canAccessLoan && (
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white/85">
                  Loan
                </span>
              )}
              {agent.canAccessProperty && (
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white/85">
                  Property
                </span>
              )}
              <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-medium text-emerald-300">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                2FA
              </span>
            </div>
          </div>
        )}

        <a
          href={publicSiteUrl('/')}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 rounded-[var(--radius-xs)] px-2.5 py-2 text-xs font-medium text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white"
        >
          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Open propcinity.in
        </a>

        <button
          type="button"
          onClick={signOut}
          className="flex w-full items-center gap-2 rounded-[var(--radius-xs)] px-2.5 py-2 text-left text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/15"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Sign out
        </button>
      </div>
    </>
  )

  return (
    <div className="flex flex-col bg-[var(--background)] md:h-dvh md:flex-row md:overflow-hidden">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-white/10 bg-[var(--surface-dark)] md:flex">
        {renderSidebarBody()}
      </aside>

      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex h-dvh w-64 flex-col bg-[var(--surface-dark)] transition-transform duration-200 md:hidden',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {renderSidebarBody(() => setSidebarOpen(false))}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)] px-4 md:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="rounded-[var(--radius-xs)] p-2 text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-[var(--text-primary)]">
              {currentPath === '/loan'
                ? 'Loan Desk'
                : currentPath === '/property'
                  ? 'Property Desk'
                  : 'Agent Overview'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {agent && (
              <span className="hidden rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] sm:inline-flex">
                {agent.visibilityScope === 'team_pool' ? 'Assigned + Team Pool' : 'Assigned Only'}
              </span>
            )}
          </div>
        </header>

        <main className="flex-1 md:overflow-y-auto md:overscroll-contain">
          <div className="p-4 pb-16 sm:p-6 lg:p-8">{children}</div>
        </main>
      </div>
    </div>
  )
}

export default function AgentLayoutClient({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const segment = useSelectedLayoutSegment()

  const isAuthRoute =
    segment === 'login' ||
    segment === 'setup' ||
    pathname === '/login' ||
    pathname.startsWith('/login/') ||
    pathname === '/setup' ||
    pathname.startsWith('/setup/') ||
    pathname === '/agent/login' ||
    pathname.startsWith('/agent/login/') ||
    pathname === '/agent/setup' ||
    pathname.startsWith('/agent/setup/')

  if (isAuthRoute) {
    return <>{children}</>
  }

  return (
    <AgentProvider>
      <AgentShell>{children}</AgentShell>
    </AgentProvider>
  )
}
