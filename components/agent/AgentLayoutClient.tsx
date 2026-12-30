'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSelectedLayoutSegment } from 'next/navigation'
import {
  AlertCircle,
  Building2,
  ExternalLink,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  X,
} from 'lucide-react'
import { BrandLogo, BrandMark } from '@/components/brand/BrandLogo'
import { AgentProvider, useAgent } from '@/components/agent/AgentContext'
import ThemeToggle from '@/components/theme/ThemeToggle'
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
  const [collapsed, setCollapsed] = useState(false)

  const currentPath = normalizeAgentPath(pathname)

  const attentionCount =
    (summary?.property?.overdue ?? 0) +
    (summary?.property?.uncontacted ?? 0) +
    (summary?.loan?.documentsPending ?? 0)

  const navItems = [
    {
      label: 'Workspace',
      href: '/',
      icon: LayoutDashboard,
      visible: true,
      badge: 0,
    },
    {
      label: 'Property CRM',
      href: '/property',
      icon: Building2,
      visible: Boolean(agent?.canAccessProperty),
      badge: summary?.property?.active ?? 0,
    },
    {
      label: 'Loan CRM',
      href: '/loan',
      icon: Landmark,
      visible: Boolean(agent?.canAccessLoan),
      badge:
        (summary?.loan?.openApplications ?? 0) + (summary?.loan?.activeCallbacks ?? 0),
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

  const renderSidebarBody = (opts?: { onNav?: () => void; isCollapsed?: boolean }) => {
    const isCollapsed = Boolean(opts?.isCollapsed)
    return (
      <>
        <div
          className={cn(
            'flex h-14 items-center border-b border-white/10',
            isCollapsed ? 'justify-center px-2' : 'justify-between px-4',
          )}
        >
          <Link
            href="/"
            onClick={opts?.onNav}
            className="space-y-0.5 leading-tight text-white"
            aria-label="Propcinity Agent CRM home"
          >
            {isCollapsed ? (
              <BrandMark variant="light" className="h-3.5 shrink-0" />
            ) : (
              <>
                <BrandLogo variant="light" className="h-[15px]" priority />
                <span className="block text-[11px] font-medium text-white/50">Agent CRM</span>
              </>
            )}
          </Link>
          {opts?.onNav && (
            <button
              type="button"
              onClick={opts.onNav}
              aria-label="Close navigation"
              className="rounded-[var(--radius-xs)] p-1.5 text-white/55 hover:bg-white/10 hover:text-white md:hidden"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <nav
          className={cn('flex-1 space-y-1 overflow-y-auto py-4', isCollapsed ? 'px-2' : 'px-2.5')}
          aria-label="Agent CRM navigation"
        >
          {!isCollapsed && (
            <p className="mb-2 px-2.5 text-xs font-semibold text-white/45">Pipelines</p>
          )}
          {navItems.map((item) => {
            const active = isActive(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={opts?.onNav}
                title={isCollapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex items-center rounded-[var(--radius-xs)] text-sm font-medium transition-colors duration-150',
                  isCollapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-2.5 py-2',
                  active
                    ? 'bg-white/[0.12] font-semibold text-white'
                    : 'text-white/65 hover:bg-white/[0.06] hover:text-white',
                )}
              >
                <item.icon
                  className={cn('h-4 w-4 shrink-0', active ? 'text-[var(--primary)]' : 'text-white/55')}
                  aria-hidden="true"
                />
                {!isCollapsed && (
                  <>
                    <span className="truncate">{item.label}</span>
                    {item.badge > 0 && (
                      <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none text-white">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </>
                )}
                {isCollapsed && item.badge > 0 && (
                  <span className="absolute right-0.5 top-0.5 inline-flex min-w-4 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-1 font-mono text-[10px] font-bold leading-4 text-white">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </Link>
            )
          })}
        </nav>

        <div className={cn('space-y-1.5 border-t border-white/10 py-3', isCollapsed ? 'px-2' : 'px-3')}>
          {agent && !isCollapsed && (
            <div className="mb-2 rounded-[var(--radius-xs)] bg-white/[0.06] px-3 py-2.5">
              <p className="truncate text-xs font-semibold text-white">{agent.name}</p>
              <p className="truncate text-[11px] text-white/55">{agent.email}</p>
              <div className="mt-2 flex flex-wrap items-center gap-1">
                {agent.canAccessProperty && (
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white/85">
                    Property
                  </span>
                )}
                {agent.canAccessLoan && (
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-white/85">
                    Loan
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
            title={isCollapsed ? 'Open propcinity.in' : undefined}
            className={cn(
              'flex items-center rounded-[var(--radius-xs)] text-xs font-medium text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white',
              isCollapsed ? 'justify-center px-2 py-2' : 'gap-2 px-2.5 py-2',
            )}
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {!isCollapsed && 'Open propcinity.in'}
          </a>

          {!opts?.onNav && (
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={cn(
                'flex w-full items-center rounded-[var(--radius-xs)] text-xs font-medium text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white',
                isCollapsed ? 'justify-center px-2 py-2' : 'gap-2 px-2.5 py-2',
              )}
            >
              {isCollapsed ? (
                <PanelLeftOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              {!isCollapsed && 'Collapse'}
            </button>
          )}

          <button
            type="button"
            onClick={signOut}
            title={isCollapsed ? 'Sign out' : undefined}
            className={cn(
              'flex w-full items-center rounded-[var(--radius-xs)] text-left text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/15',
              isCollapsed ? 'justify-center px-2 py-2' : 'gap-2 px-2.5 py-2',
            )}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {!isCollapsed && 'Sign out'}
          </button>
        </div>
      </>
    )
  }

  return (
    <div className="flex flex-col bg-[var(--background)] md:h-dvh md:flex-row md:overflow-hidden">
      <aside
        className={cn(
          'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-white/10 bg-[var(--surface-dark)] transition-[width] duration-150 md:flex',
          collapsed ? 'w-16' : 'w-56',
        )}
      >
        {renderSidebarBody({ isCollapsed: collapsed })}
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
        {renderSidebarBody({ onNav: () => setSidebarOpen(false) })}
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
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="text-sm font-bold text-[var(--text-primary)]">
              {currentPath === '/loan'
                ? 'Loan CRM'
                : currentPath === '/property'
                  ? 'Property CRM'
                  : 'Agent Workspace'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {attentionCount > 0 && (
              <Link
                href={agent?.canAccessProperty ? '/property?preset=due' : '/loan?status=documents_pending'}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--danger)]/30 bg-[var(--danger-light)] px-2.5 py-1 text-xs font-semibold text-[var(--danger)]"
              >
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                {attentionCount} need{attentionCount === 1 ? 's' : ''} action
              </Link>
            )}
            {agent && (
              <span className="hidden rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] sm:inline-flex">
                {agent.visibilityScope === 'team_pool' ? 'Assigned + Team Pool' : 'Assigned Only'}
              </span>
            )}
            <ThemeToggle />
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
    return (
      <>
        <div className="fixed right-4 top-4 z-50 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]">
          <ThemeToggle />
        </div>
        {children}
      </>
    )
  }

  return (
    <AgentProvider>
      <AgentShell>{children}</AgentShell>
    </AgentProvider>
  )
}
