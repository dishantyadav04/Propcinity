import { isClosedStatus } from '@/lib/lead-crm'
import type { LeadIntent } from '@/types/admin-lead'

export const FIRST_CONTACT_SLA_HOURS = { hot: 2, warm: 24, cold: 72 } as const

export type SlaState = 'met' | 'ok' | 'due_soon' | 'breached' | 'na'

export type SlaResult = {
  state: SlaState
  label: string
  msRemaining: number
}

function humanize(ms: number): string {
  const value = Math.max(0, ms)
  if (value < 60_000) return `${Math.max(1, Math.round(value / 1000))}s`
  if (value < 3_600_000) return `${Math.round(value / 60_000)}m`
  if (value < 86_400_000) return `${Math.round(value / 3_600_000)}h`
  return `${Math.round(value / 86_400_000)}d`
}

export function relativeTime(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'Not set'
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return 'Not set'
  const delta = then - now
  if (Math.abs(delta) < 45_000) return 'Just now'
  if (delta > 0) return `in ${humanize(delta)}`
  return `${humanize(-delta)} ago`
}

export function firstContactSla(
  lead: {
    intent_label: LeadIntent | null
    created_at: string
    first_contacted_at: string | null
    status: string
  },
  now = Date.now(),
): SlaResult {
  if (isClosedStatus(lead.status)) {
    return { state: 'na', label: 'Closed', msRemaining: 0 }
  }

  if (lead.first_contacted_at) {
    return {
      state: 'met',
      label: `Contacted ${humanize(now - new Date(lead.first_contacted_at).getTime())} ago`,
      msRemaining: 0,
    }
  }

  const intent = lead.intent_label ?? 'warm'
  const windowMs = FIRST_CONTACT_SLA_HOURS[intent] * 3_600_000
  const due = new Date(lead.created_at).getTime() + windowMs
  const remaining = due - now

  if (remaining <= 0) {
    return { state: 'breached', label: `Breached ${humanize(-remaining)} ago`, msRemaining: remaining }
  }

  if (remaining < windowMs * 0.25) {
    return { state: 'due_soon', label: `Due in ${humanize(remaining)}`, msRemaining: remaining }
  }

  return { state: 'ok', label: `Due in ${humanize(remaining)}`, msRemaining: remaining }
}
