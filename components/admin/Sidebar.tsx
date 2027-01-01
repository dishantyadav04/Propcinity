'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Building2,
  ClipboardList,
  HardHat,
  History,
  Image as ImageIcon,
  Landmark,
  LayoutDashboard,
  Mail,
  MapPin,
  MessageSquare,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  Settings,
  Users,
  UsersRound,
  ExternalLink,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAdminCounts } from '@/hooks/useAdminCounts'
import { BrandLogo, BrandMark } from '@/components/brand/BrandLogo'
import { publicSiteUrl } from '@/lib/admin-host'

type NavItem = {
  label: string
  href: string
  icon: LucideIcon
  badgeKey?: 'leadsAttention' | 'unreadContact'
}

type NavGroup = { label: string | null; items: NavItem[] }

const ADMIN_NAV_GROUPS: NavGroup[] = [
  { label: null, items: [{ label: 'Overview', href: '/', icon: LayoutDashboard }] },
  {
    label: 'Sales',
    items: [
      { label: 'Leads', href: '/leads', icon: MessageSquare, badgeKey: 'leadsAttention' },
      { label: 'Loan Apps', href: '/applications', icon: ClipboardList },
      { label: 'Contact', href: '/contact', icon: Mail, badgeKey: 'unreadContact' },
      { label: 'Users', href: '/users', icon: Users },
      { label: 'Team', href: '/team', icon: UsersRound },
    ],
  },
  {
    label: 'Content',
    items: [
      { label: 'Projects', href: '/projects', icon: Building2 },
      { label: 'Builders', href: '/builders', icon: HardHat },
      { label: 'Blogs', href: '/blogs', icon: Newspaper },
      { label: 'Banks', href: '/banks', icon: Landmark },
      { label: 'Landmarks', href: '/landmarks', icon: MapPin },
      { label: 'WebP Converter', href: '/webp-converter', icon: ImageIcon },
      { label: 'RERA', href: '/rera', icon: QrCode },
    ],
  },
  {
    label: 'System',
    items: [
      { label: 'Settings', href: '/settings', icon: Settings },
      { label: 'Activity', href: '/activity', icon: History },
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
      className="ml-auto inline-flex min-w-5 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none text-white"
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

  // Normalize /admin prefix so SSR (which may see the rewritten /admin path)
  // and client hydration (which sees the clean subdomain path) always match.
  const normalizedPathname =
    pathname === '/admin'
      ? '/'
      : pathname.startsWith('/admin/')
        ? pathname.slice('/admin'.length)
        : pathname

  const isActive = (href: string) =>
    href === '/'
      ? normalizedPathname === '/'
      : normalizedPathname === href || normalizedPathname.startsWith(`${href}/`)

  return (
    <>
      {showHeader && (
        <div className={cn('flex h-14 items-center border-b border-white/10', collapsed ? 'justify-center px-2' : 'justify-between px-4')}>
          <Link href="/" className="flex items-center gap-2.5 text-white" onClick={onNavClick} aria-label="Propcinity admin home">
            {collapsed ? (
              <BrandMark variant="light" className="h-3.5 shrink-0" />
            ) : (
              <div className="space-y-0.5 leading-tight">
                <BrandLogo variant="light" className="h-[15px]" priority />
                <span className="block text-[11px] font-medium text-white/50">Operations</span>
              </div>
            )}
          </Link>
        </div>
      )}

      <nav className={cn('flex-1 overflow-y-auto py-3', collapsed ? 'px-2' : 'px-2.5')} aria-label="Admin navigation">
        {ADMIN_NAV_GROUPS.map((group, groupIndex) => (
          <div key={group.label ?? 'root'} className={groupIndex > 0 ? 'mt-4 pt-3 border-t border-white/[0.07]' : ''}>
            {group.label && !collapsed && (
              <p className="mb-1.5 px-2.5 text-xs font-semibold text-white/45">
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
                      'relative flex items-center rounded-[var(--radius-xs)] text-sm font-medium transition-colors duration-150',
                      collapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-2.5 py-2',
                      active
                        ? 'bg-white/[0.11] font-semibold text-white'
                        : 'text-white/65 hover:bg-white/[0.06] hover:text-white',
                    )}
                  >
                    {active && (
                      <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-[var(--primary)]" aria-hidden="true" />
                    )}
                    <item.icon
                      className={cn('h-4 w-4 shrink-0', active ? 'text-[var(--primary)]' : 'text-white/55')}
                      aria-hidden="true"
                    />
                    {!collapsed && (
                      <>
                        <span className="truncate">{item.label}</span>
                        {badge && <Badge count={badge.count} label={badge.label} />}
                      </>
                    )}
                    {collapsed && badge && badge.count > 0 && (
                      <span
                        aria-label={`${badge.count} ${badge.label}`}
                        className="absolute right-0.5 top-0.5 inline-flex min-w-4 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-1 font-mono text-[10px] font-bold leading-4 text-white"
                      >
                        {badge.count > 99 ? '99+' : badge.count}
                      </span>
                    )}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className={cn('space-y-0.5 border-t border-white/10 py-3', collapsed ? 'px-2' : 'px-2.5')}>
        <a
          href={publicSiteUrl('/')}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onNavClick}
          title={collapsed ? 'View live site' : undefined}
          className={cn(
            'flex items-center rounded-[var(--radius-xs)] text-sm font-medium text-white/55 transition-colors duration-150 hover:bg-white/[0.06] hover:text-white',
            collapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-2.5 py-2',
          )}
        >
          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!collapsed && 'View live site'}
        </a>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'flex w-full items-center rounded-[var(--radius-xs)] text-sm font-medium text-white/55 transition-colors duration-150 hover:bg-white/[0.06] hover:text-white',
              collapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-2.5 py-2',
            )}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4 shrink-0" /> : <PanelLeftClose className="h-4 w-4 shrink-0" />}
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
    let active = true
    queueMicrotask(() => {
      if (active) setCollapsed(readCollapsed())
    })
    return () => { active = false }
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
          'sticky top-0 z-0 hidden h-dvh shrink-0 flex-col border-r border-white/10 bg-[var(--surface-dark)] md:flex',
          collapsed ? 'w-16' : 'w-56',
        )}
      >
        <SidebarContent collapsed={collapsed} onToggleCollapse={toggleCollapsed} />
      </aside>

      {open && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/50 md:hidden"
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex h-dvh w-60 flex-col bg-[var(--surface-dark)] transition-transform duration-200 md:hidden',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
          <Link href="/" className="flex items-center text-white" onClick={onClose} aria-label="Propcinity admin home">
            <div className="space-y-0.5 leading-tight">
              <BrandLogo variant="light" className="h-[15px]" />
              <span className="block text-[11px] font-medium text-white/50">Operations</span>
            </div>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="rounded-[var(--radius-xs)] p-1.5 text-white/55 transition-colors duration-150 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <SidebarContent onNavClick={onClose} showHeader={false} />
      </aside>
    </>
  )
}
