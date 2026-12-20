'use client'

import {
  CalendarClock,
  CalendarDays,
  CalendarX,
  ClipboardList,
  Mail,
  MessageCircle,
  Phone,
  RefreshCcw,
  Settings2,
  UserRound,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import Badge from '@/components/ui/Badge'
import StatusBadge from '@/components/admin/ui/StatusBadge'
import { firstContactSla } from '@/lib/lead-sla'
import type { AdminLead, LeadActivityType, LeadIntent } from '@/types/admin-lead'

const SLA_TONE: Record<string, 'neutral' | 'primary' | 'success' | 'warning' | 'danger'> = {
  met: 'success',
  ok: 'neutral',
  due_soon: 'warning',
  breached: 'danger',
  na: 'neutral',
}

export function IntentBadge({ intent, score }: { intent: LeadIntent | null; score: number | null }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <StatusBadge kind="intent" value={intent} />
      {typeof score === 'number' && (
        <span className="font-mono text-xs font-bold tabular-nums text-[var(--text-muted)]">{score}</span>
      )}
    </span>
  )
}

export function SlaBadge({ lead }: { lead: Pick<AdminLead, 'intent_label' | 'created_at' | 'first_contacted_at' | 'status'> }) {
  const sla = firstContactSla(lead)
  return (
    <Badge tone={SLA_TONE[sla.state] ?? 'neutral'} className="whitespace-nowrap">
      {sla.label}
    </Badge>
  )
}

export function AdvisorAvatar({ name, className }: { name: string | null | undefined; className?: string }) {
  const initials = (name ?? 'NA')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
  return (
    <span
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] font-mono text-xs font-bold text-[var(--text-primary)] ${className ?? ''}`}
      aria-hidden="true"
    >
      {initials || 'NA'}
    </span>
  )
}

const ACTIVITY_ICONS: Record<LeadActivityType, LucideIcon> = {
  note: ClipboardList,
  call: Phone,
  whatsapp: MessageCircle,
  email: Mail,
  status_change: RefreshCcw,
  assignment: UserRound,
  follow_up: CalendarDays,
  site_visit: CalendarDays,
  system: Settings2,
  consultation_cancelled: CalendarX,
  consultation_rescheduled: CalendarClock,
}

export function ActivityIcon({ type }: { type: LeadActivityType }) {
  const Icon = ACTIVITY_ICONS[type] ?? ClipboardList
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]">
      <Icon className="h-4 w-4" aria-hidden="true" />
    </span>
  )
}

export function DetailField({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 text-sm">
      <dt className="shrink-0 text-[var(--text-muted)]">{label}</dt>
      <dd className="text-right font-semibold text-[var(--text-primary)]">{value}</dd>
    </div>
  )
}
