'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Briefcase,
  Compass,
  GitCompareArrows,
  Home,
  ListChecks,
  Sparkles,
  User,
  UserCheck,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useGuestMode } from '@/hooks/useGuestMode'
import { GUEST_AI_CHAT_HREF } from '@/lib/auth-links'
import { FLAGS } from '@/lib/feature-flags'

const CONSULTING_NAV_ITEMS = [
  { label: 'Home', href: '/', icon: Home },
  { label: 'Shortlist', href: '/shortlist', icon: ListChecks },
  { label: 'My Case', href: '/case', icon: Briefcase },
  { label: 'Advisor', href: '/advisors', icon: UserCheck },
  { label: 'Profile', href: '/profile', icon: User },
]

const GUEST_NAV_ITEMS = [
  { label: 'Home', href: '/', icon: Home },
  { label: 'Explore', href: '/explore', icon: Compass },
  { label: 'AI Chat', href: GUEST_AI_CHAT_HREF, icon: Sparkles },
  { label: 'Compare', href: '/compare', icon: GitCompareArrows },
]

const USER_NAV_ITEMS = [
  { label: 'Dashboard', href: '/dashboard', icon: Home },
  { label: 'Explore', href: '/explore', icon: Compass },
  { label: 'AI Chat', href: '/ai-chat', icon: Sparkles },
  { label: 'Compare', href: '/compare', icon: GitCompareArrows },
]

export default function BottomNav() {
  const pathname = usePathname()
  const { isGuest: isGuestRaw, isChecking } = useGuestMode()
  const isGuest = !isChecking && isGuestRaw

  if (
    pathname.startsWith('/admin') ||
    pathname.startsWith('/advisor') ||
    pathname.startsWith('/auth') ||
    pathname === '/onboarding' ||
    pathname === '/start' ||
    pathname === '/privacy-policy' ||
    pathname === '/terms-and-conditions' ||
    pathname === '/cookies'
  ) {
    return null
  }

  const useConsulting =
    FLAGS.consulting_shell ||
    pathname.startsWith('/shortlist') ||
    pathname.startsWith('/decision-room') ||
    pathname.startsWith('/case') ||
    pathname.startsWith('/advisors') ||
    pathname.startsWith('/tools') ||
    pathname.startsWith('/guides') ||
    pathname.startsWith('/how-it-works') ||
    pathname.startsWith('/services') ||
    pathname.startsWith('/trust')

  if (!useConsulting && pathname === '/') return null

  const resolvedItems = useConsulting
    ? CONSULTING_NAV_ITEMS
    : isGuest
      ? GUEST_NAV_ITEMS
      : USER_NAV_ITEMS

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="flex h-16 items-center justify-around px-2">
        {resolvedItems.map((item) => {
          const itemPath = item.href.split('?')[0]
          const isActive =
            itemPath === '/'
              ? pathname === '/'
              : pathname === itemPath || pathname.startsWith(`${itemPath}/`)
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex flex-col items-center gap-1 rounded-[var(--radius-xs)] px-2.5 py-2 transition-all',
                isActive ? 'text-[var(--primary-strong)]' : 'text-[var(--text-muted)]',
              )}
            >
              <item.icon
                className={cn('h-5 w-5', isActive && 'fill-[var(--primary)]/10')}
                aria-hidden="true"
              />
              <span
                className={cn(
                  'text-[11px] font-bold leading-none',
                  isActive ? 'text-[var(--primary-strong)]' : 'text-[var(--text-muted)]',
                )}
              >
                {item.label}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
