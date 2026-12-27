'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BookOpen, Calculator, ClipboardList, FileCheck2, Landmark, Scale, Wallet } from 'lucide-react'

const ITEMS = [
  { href: '/loans', label: 'Loan Advisor', icon: Landmark },
  { href: '/loans/apply', label: 'Check & Apply', icon: FileCheck2 },
  { href: '/loans/applications', label: 'Track Apps', icon: ClipboardList },
  { href: '/loans/affordability', label: 'Affordability', icon: Wallet },
  { href: '/loans/emi-calculator', label: 'EMI calculator', icon: Calculator },
  { href: '/loans/compare', label: 'Compare banks', icon: Scale },
  { href: '/loans/guides', label: 'Guides', icon: BookOpen },
] as const

export default function LoansSubnav() {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Home loan tools"
      className="border-b border-[var(--border)] bg-[var(--surface)]"
    >
      <div className="mx-auto flex max-w-6xl items-center gap-1 overflow-x-auto scrollbar-hide px-4 sm:px-6">
        {ITEMS.map((item) => {
          const active = pathname === item.href
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`relative inline-flex min-h-11 shrink-0 items-center gap-2 px-3.5 text-xs font-semibold transition-colors duration-150 ${
                active
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon
                className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[var(--primary-strong)]' : 'text-[var(--text-muted)]'}`}
                aria-hidden="true"
              />
              <span>{item.label}</span>
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-3.5 right-3.5 h-0.5 bg-[var(--primary)]"
                />
              )}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
