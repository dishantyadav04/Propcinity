export const ACTIVE_STATUSES = [
  'new',
  'contacted',
  'site_visit_scheduled',
  'site_visit_done',
  'qualified',
  'negotiating',
] as const

export const CLOSED_STATUSES = ['closed_won', 'closed_lost', 'rejected'] as const

export function isClosedStatus(status: string): boolean {
  return (CLOSED_STATUSES as readonly string[]).includes(status)
}
