import { formatIndianPrice } from '@/lib/utils'
import type { LeadIntent, LeadStatus } from '@/types/admin-lead'

export const LEAD_STATUS_OPTIONS: { value: LeadStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'site_visit_scheduled', label: 'Visit scheduled' },
  { value: 'site_visit_done', label: 'Visit done' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'negotiating', label: 'Negotiating' },
  { value: 'closed_won', label: 'Closed won' },
  { value: 'closed_lost', label: 'Closed lost' },
  { value: 'rejected', label: 'Rejected' },
]

export const BOARD_STATUSES: { value: LeadStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'site_visit_scheduled', label: 'Visit scheduled' },
  { value: 'site_visit_done', label: 'Visit done' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'negotiating', label: 'Negotiating' },
]

export const LEAD_SORT_OPTIONS = [
  { value: 'priority', label: 'Priority' },
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'score', label: 'Intent score' },
  { value: 'follow_up', label: 'Next follow-up' },
  { value: 'last_contacted', label: 'Last contacted' },
]

export const FOLLOW_UP_OPTIONS = [
  { value: '', label: 'Any follow-up' },
  { value: 'due', label: 'Due or overdue' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'today', label: 'Due today' },
  { value: 'week', label: 'Next 7 days' },
  { value: 'none', label: 'No follow-up set' },
]

export const INTENT_OPTIONS: { value: '' | LeadIntent; label: string }[] = [
  { value: '', label: 'Any intent' },
  { value: 'hot', label: 'Hot' },
  { value: 'warm', label: 'Warm' },
  { value: 'cold', label: 'Cold' },
]

export function formatBudget(
  min: number | null | undefined,
  max: number | null | undefined,
  isOpen = false,
): string {
  const format = (value: number | null | undefined) => {
    if (!value || value <= 0) return null
    return formatIndianPrice(value, 1).replace(' ', '')
  }
  const fMin = format(min)
  const fMax = format(max)
  if (!fMin && !fMax) return 'Budget not set'
  if (isOpen || !fMax) return `${fMin ?? 'Any'}+`
  if (!fMin) return `Up to ${fMax}`
  return `${fMin} - ${fMax}`
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return 'Not set'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not set'
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return 'Not set'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not set'
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Value for a datetime-local input, in the browser's timezone. */
export function toLocalInput(value: string | null | undefined): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

export function fromLocalInput(value: string): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

export function humanizeStatus(status: string): string {
  return LEAD_STATUS_OPTIONS.find((option) => option.value === status)?.label
    ?? status.replace(/_/g, ' ')
}

export function humanizeQualification(value: string | null | undefined): string {
  if (!value) return 'Not set'
  return value.replace(/_/g, ' ')
}

export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return 'No phone'
  const digits = phone.replace(/\D/g, '')
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`
  return phone
}

export function isOverdue(value: string | null | undefined, now = Date.now()): boolean {
  if (!value) return false
  const time = new Date(value).getTime()
  return !Number.isNaN(time) && time < now
}

export function nextFollowUpTone(value: string | null | undefined): 'danger' | 'warning' | 'muted' {
  if (!value) return 'muted'
  const time = new Date(value).getTime()
  if (Number.isNaN(time)) return 'muted'
  const now = Date.now()
  if (time < now) return 'danger'
  if (time - now < 86_400_000) return 'warning'
  return 'muted'
}
