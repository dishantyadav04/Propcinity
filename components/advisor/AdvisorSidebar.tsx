'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Briefcase,
  CalendarClock,
  LayoutDashboard,
  MapPin,
  MessageSquare,
  ShieldCheck,
  User,
} from 'lucide-react'
import type { StaffRole } from '@/types/advisor'

const NAV_ITEMS = [
  { label: 'Today', href: '/advisor', icon: LayoutDashboard },
  { label: 'Cases', href: '/advisor/cases', icon: Briefcase },
  { label: 'Messages', href: '/advisor/messages', icon: MessageSquare },
  { label: 'Verification', href: '/advisor/verification', icon: ShieldCheck },
  { label: 'Locality data', href: '/advisor/locality', icon: MapPin },
  { label: 'Availability', href: '/advisor/availability', icon: CalendarClock },
  { label: 'Profile', href: '/advisor/profile', icon: User },
]

const ROLE_LABELS: Record<StaffRole, string> = {
  advisor: 'Property Advisor',
  senior_advisor: 'Senior Advisor',
  legal_reviewer: 'Legal Reviewer',
  finance_consultant: 'Finance Consultant',
}

export function AdvisorSidebar({
  staffRole,
  name,
}: {
  staffRole: StaffRole
  name: string
}) {
  const pathname = usePathname()

  const isActive = (href: string) =>
    href === '/advisor' ? pathname === '/advisor' : pathname.startsWith(href)

  return (
    <aside className="flex flex-col border-b border-[var(--border)] bg-[var(--surface)] md:sticky md:top-0 md:h-dvh md:border-b-0 md:border-r">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
        <Link href="/advisor" className="flex items-center gap-2.5">
          <span
            className="text-lg font-black tracking-tight text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Prop<span className="text-[var(--primary)]">cinity</span>
          </span>
          <span className="rounded-full bg-[var(--primary-light)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--primary)]">
            Advisor
          </span>
        </Link>
      </div>

      <nav aria-label="Advisor workspace navigation" className="flex gap-1 overflow-x-auto px-3 py-3 md:flex-1 md:flex-col md:overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const active = isActive(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex shrink-0 items-center gap-2.5 rounded-[var(--radius-xs)] px-3 py-2 text-sm font-semibold transition-colors ${
                active
                  ? 'bg-[var(--primary-light)] text-[var(--primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]'
              }`}
            >
              <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>

      <div className="hidden border-t border-[var(--border)] px-5 py-4 md:block">
        <p className="truncate text-sm font-bold text-[var(--text-primary)]">{name}</p>
        <p className="text-xs font-medium text-[var(--text-muted)]">{ROLE_LABELS[staffRole]}</p>
      </div>
    </aside>
  )
}

export default AdvisorSidebar
