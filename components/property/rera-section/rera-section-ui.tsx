'use client'

import type React from 'react'
import type { ReraTabId } from '@/lib/project-tabs'

export interface ReraRegistrationEntry {
  id: string
  reraId: string
  normalizedId: string | null
  reraLink?: string
  description?: string
}

export interface ReraTabDef {
  id: ReraTabId
  label: string
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
  badge?: number
}

export function statusPillClass(status: string): string {
  const s = status.toLowerCase()
  if (s.includes('active') || s.includes('completed') || s.includes('registered')) {
    return 'border-[var(--success)]/30 bg-[var(--success-light)] text-[var(--success)]'
  }
  if (s.includes('lapsed') || s.includes('revoked') || s.includes('abeyance')) {
    return 'border-[var(--danger)]/30 bg-[var(--danger-light)] text-[var(--danger)]'
  }
  return 'border-[var(--warning)]/30 bg-[var(--warning-light)] text-[var(--warning)]'
}

export function severityPillClass(severity: 'info' | 'warning' | 'critical'): string {
  if (severity === 'critical')
    return 'border-[var(--danger)]/30 bg-[var(--danger-light)] text-[var(--danger)]'
  if (severity === 'warning')
    return 'border-[var(--warning)]/30 bg-[var(--warning-light)] text-[var(--warning)]'
  return 'border-[var(--border-strong)] bg-[var(--background)] text-[var(--text-secondary)]'
}

export function EmptyNote({ message }: { message: string }) {
  return (
    <div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border-strong)] bg-[var(--background)] p-6 text-center text-xs text-[var(--text-muted)]">
      {message}
    </div>
  )
}
