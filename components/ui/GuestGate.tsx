'use client'

import { Lock } from 'lucide-react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { AUTH_SIGNUP_HREF } from '@/lib/auth-links'

interface GuestGateProps {
  children: React.ReactNode
  isGuest: boolean
  label?: string
  blur?: boolean
  inline?: boolean
  href?: string
  ctaLabel?: string
}

export default function GuestGate({
  children,
  isGuest,
  label = 'Create a free account to unlock',
  blur = true,
  inline = false,
  href = AUTH_SIGNUP_HREF,
  ctaLabel = 'Get started free',
}: GuestGateProps) {
  if (!isGuest) return <>{children}</>

  if (inline) {
    return (
      <div className="relative inline-flex items-center">
        <div className="pointer-events-none select-none opacity-30">{children}</div>
        <div className="absolute inset-0 flex items-center justify-center">
          <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
        </div>
      </div>
    )
  }

  return (
    <div className="relative">
      {blur && (
        <motion.div
          className="pointer-events-none select-none"
          initial={{ filter: 'blur(0px)', opacity: 1 }}
          animate={{ filter: 'blur(6px)', opacity: 0.35 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
          {children}
        </motion.div>
      )}
      <motion.div
        className={`${blur ? 'absolute inset-0' : ''} flex flex-col items-center justify-center gap-3 p-6 text-center`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)]">
          <Lock className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
        </div>
        <p className="max-w-[220px] text-sm font-semibold leading-snug text-[var(--text-primary)]">
          {label}
        </p>
        <Link
          href={href}
          className="inline-flex min-h-11 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white shadow-[var(--shadow-sm)] transition-colors duration-150 hover:bg-[var(--primary-hover)]"
        >
          {ctaLabel}
        </Link>
      </motion.div>
    </div>
  )
}
