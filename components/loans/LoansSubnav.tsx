'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BookOpen, Calculator, Landmark, Scale, Wallet } from 'lucide-react'

const ITEMS = [
  { href: '/loans', label: 'Loans hub', icon: Landmark },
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
      <div className="mx-auto flex max-w-5xl items-center gap-1.5 overflow-x-auto px-4 py-2.5 sm:px-6">
        {ITEMS.map((item) => {
          const active = pathname === item.href
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                active
                  ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                  : 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:border-[var(--primary)]/40 hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
