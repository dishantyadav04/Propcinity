'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Briefcase,
  Building2,
  HardHat,
  History,
  LayoutDashboard,
  Mail,
  MapPin,
  MessageSquare,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  UserCheck,
  Users,
  UsersRound,
  ExternalLink,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAdminCounts } from '@/hooks/useAdminCounts'

type NavItem = {
  label: string
  href: string
  icon: LucideIcon
  badgeKey?: 'leadsAttention' | 'unreadContact'
}

type NavGroup = { label: string | null; items: NavItem[] }

const ADMIN_NAV_GROUPS: NavGroup[] = [
  { label: null, items: [{ label: 'Overview', href: '/admin', icon: LayoutDashboard }] },
  {
    label: 'Sales',
    items: [
      { label: 'Leads', href: '/admin/leads', icon: MessageSquare, badgeKey: 'leadsAttention' },
      { label: 'Cases', href: '/admin/cases', icon: Briefcase },
      { label: 'Advisors', href: '/admin/advisors', icon: UserCheck },
      { label: 'Contact', href: '/admin/contact', icon: Mail, badgeKey: 'unreadContact' },
      { label: 'Users', href: '/admin/users', icon: Users },
      { label: 'Team', href: '/admin/team', icon: UsersRound },
    ],
  },
  {
    label: 'Content',
    items: [
      { label: 'Projects', href: '/admin/projects', icon: Building2 },
      { label: 'Builders', href: '/admin/builders', icon: HardHat },
      { label: 'Localities', href: '/admin/localities', icon: MapPin },
      { label: 'Blogs', href: '/admin/blogs', icon: Newspaper },
    ],
  },
  {
    label: 'System',
    items: [
      { label: 'Activity', href: '/admin/activity', icon: History },
    ],
  },
]

const COLLAPSED_KEY = 'admin_sidebar_collapsed'

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

function Badge({ count, label }: { count: number; label: string }) {
  if (count <= 0) return null
  const display = count > 99 ? '99+' : String(count)
  return (
    <span
      aria-label={`${count} ${label}`}
      className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--primary)] px-1.5 py-0.5 text-xs font-black leading-none text-white"
    >
      {display}
    </span>
  )
}

function SidebarContent({
  onNavClick,
  showHeader = true,
  collapsed = false,
  onToggleCollapse,
}: {
  onNavClick?: () => void
  showHeader?: boolean
  collapsed?: boolean
  onToggleCollapse?: () => void
}) {
  const pathname = usePathname()
  const counts = useAdminCounts()

  const isActive = (href: string) =>
    href === '/admin' ? pathname === href : pathname.startsWith(href)

  return (
    <>
      {showHeader && (
        <div className={cn('flex items-center border-b border-white/5 py-5', collapsed ? 'justify-center px-2' : 'justify-between px-6')}>
          <Link href="/admin" className="flex items-center gap-3" onClick={onNavClick} aria-label="Propcinity admin home">
            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-[var(--primary)] text-sm font-black text-white">
              P
            </div>
            {!collapsed && (
              <div>
                <span className="text-sm font-black tracking-tight text-white" style={{ fontFamily: 'var(--font-display)' }}>
                  Prop<span className="text-[var(--primary)]">cinity</span>
                </span>
                <p className="text-xs font-bold uppercase tracking-widest text-white/30">Admin</p>
              </div>
            )}
          </Link>
        </div>
      )}

      <nav className={cn('flex-1 overflow-y-auto py-4', collapsed ? 'px-2' : 'px-3')} aria-label="Admin navigation">
        {ADMIN_NAV_GROUPS.map((group, groupIndex) => (
          <div key={group.label ?? 'root'} className={groupIndex > 0 ? 'mt-5' : ''}>
            {group.label && !collapsed && (
              <p className="mb-1 px-3 text-xs font-black uppercase tracking-widest text-white/30">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(item.href)
                const badge = item.badgeKey
                  ? item.badgeKey === 'leadsAttention'
                    ? { count: counts.leadsAttention, label: 'leads need attention' }
                    : { count: counts.unreadContact, label: 'unread contact messages' }
                  : null
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavClick}
                    title={collapsed ? item.label : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'relative flex items-center rounded-lg text-sm font-semibold transition-all',
                      collapsed ? 'justify-center px-2 py-3' : 'gap-3 px-3 py-2.5',
                      active
                        ? 'bg-[var(--primary-light)] text-[var(--text-primary)]'
                        : 'text-white/50 hover:bg-white/5 hover:text-white/90',
                    )}
                  >
                    {active && (
                      <span className="absolute inset-y-1.5 left-0 w-1 rounded-full bg-[var(--primary)]" aria-hidden="true" />
                    )}
                    <item.icon className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                    {!collapsed && (
                      <>
                        <span>{item.label}</span>
                        {badge && <Badge count={badge.count} label={badge.label} />}
                      </>
                    )}
                    {collapsed && badge && badge.count > 0 && (
                      <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--primary)]" aria-hidden="true" />
                    )}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className={cn('space-y-0.5 border-t border-white/5 py-4', collapsed ? 'px-2' : 'px-3')}>
        <Link
          href="/"
          target="_blank"
          onClick={onNavClick}
          title={collapsed ? 'View live site' : undefined}
          className={cn(
            'flex items-center rounded-lg text-sm font-semibold text-white/40 transition-all hover:bg-white/5 hover:text-white/70',
            collapsed ? 'justify-center px-2 py-3' : 'gap-3 px-3 py-2.5',
          )}
        >
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
          {!collapsed && 'View live site'}
        </Link>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'flex w-full items-center rounded-lg text-sm font-semibold text-white/40 transition-all hover:bg-white/5 hover:text-white/70',
              collapsed ? 'justify-center px-2 py-3' : 'gap-3 px-3 py-2.5',
            )}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            {!collapsed && 'Collapse'}
          </button>
        )}
      </div>
    </>
  )
}

export default function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [collapsed, setCollapsed] = useState(false)

  useEffect(() => {
    setCollapsed(readCollapsed())
  }, [])

  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden'
    else document.body.style.overflow = ''
    return () => { document.body.style.overflow = '' }
  }, [open])

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      const next = !value
      try {
        window.localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0')
      } catch {
        // Sidebar layout is a convenience; storage may be unavailable.
      }
      return next
    })
  }

  return (
    <>
      <aside
        className={cn(
          'sticky top-0 z-0 hidden h-dvh flex-col bg-[var(--surface-dark)] transition-[width] duration-200 md:flex',
          collapsed ? 'w-16' : 'w-60',
        )}
      >
        <SidebarContent collapsed={collapsed} onToggleCollapse={toggleCollapsed} />
      </aside>

      {open && <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={onClose} />}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex h-dvh w-60 flex-col bg-[var(--surface-dark)] transition-transform duration-200 md:hidden',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex items-center justify-between border-b border-white/5 px-6 py-5">
          <Link href="/admin" className="flex items-center gap-3" onClick={onClose}>
            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-[var(--primary)] text-sm font-black text-white">
              P
            </div>
            <div>
              <span className="text-sm font-black tracking-tight text-white" style={{ fontFamily: 'var(--font-display)' }}>
                Prop<span className="text-[var(--primary)]">cinity</span>
              </span>
              <p className="text-xs font-bold uppercase tracking-widest text-white/30">Admin</p>
            </div>
          </Link>
          <button onClick={onClose} aria-label="Close navigation" className="p-1.5 text-white/40 hover:text-white/80">
            <X className="h-4 w-4" />
          </button>
        </div>
        <SidebarContent onNavClick={onClose} showHeader={false} />
      </aside>
    </>
  )
}
