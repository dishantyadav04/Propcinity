import type { LeadCounts } from '@/types/admin-lead'

export type LeadViewId =
  | 'today'
  | 'hot'
  | 'uncontacted'
  | 'overdue'
  | 'stale'
  | 'unassigned'
  | 'site_visits'
  | 'cold_pool'
  | 'active_consultations'
  | 'all'
  | 'closed'
  | 'custom'

export type LeadUrlState = {
  view: LeadViewId
  search: string
  status: string
  intent: string
  assigned: string
  followUp: string
  journey: string
  uncontacted: string
  stale: string
  scope: string
  sort: string
  page: string
  pageSize: string
  mode: 'list' | 'board'
  lead: string
}

export const LEAD_URL_DEFAULTS: LeadUrlState = {
  view: 'today',
  search: '',
  status: '',
  intent: '',
  assigned: '',
  followUp: '',
  journey: '',
  uncontacted: '',
  stale: '',
  scope: '',
  sort: 'priority',
  page: '1',
  pageSize: '20',
  mode: 'list',
  lead: '',
}

const FILTER_RESET = {
  search: '',
  status: '',
  intent: '',
  assigned: '',
  followUp: '',
  journey: '',
  uncontacted: '',
  stale: '',
  scope: '',
  page: '1',
  lead: '',
} as const

export type LeadView = {
  id: Exclude<LeadViewId, 'custom'>
  label: string
  params: Partial<LeadUrlState>
}

export const LEAD_VIEWS: LeadView[] = [
  { id: 'today', label: 'Today', params: { followUp: 'due' } },
  { id: 'hot', label: 'Hot', params: { intent: 'hot', uncontacted: '1' } },
  { id: 'uncontacted', label: 'Uncontacted', params: { uncontacted: '1' } },
  { id: 'overdue', label: 'Overdue', params: { followUp: 'overdue' } },
  { id: 'stale', label: 'Stale', params: { stale: '1' } },
  { id: 'unassigned', label: 'Unassigned', params: { assigned: 'unassigned' } },
  { id: 'site_visits', label: 'Site visits', params: { status: 'site_visit_scheduled', sort: 'follow_up' } },
  { id: 'cold_pool', label: 'Cold pool', params: { journey: 'onboarding' } },
  { id: 'active_consultations', label: 'Consultations', params: { journey: 'consultation_requested' } },
  { id: 'all', label: 'All', params: { scope: 'all' } },
  { id: 'closed', label: 'Closed', params: { scope: 'closed' } },
]

export function viewPatch(id: LeadViewId): Partial<LeadUrlState> {
  const view = LEAD_VIEWS.find((item) => item.id === id)
  if (!view) {
    return { ...FILTER_RESET, view: 'custom', page: '1' }
  }
  return {
    ...FILTER_RESET,
    ...view.params,
    view: view.id,
    page: '1',
  }
}

export function clearFiltersPatch(): Partial<LeadUrlState> {
  return { ...FILTER_RESET, view: 'custom', page: '1' }
}

export function viewCount(id: LeadViewId, counts: LeadCounts | null): number | null {
  if (!counts) return null
  switch (id) {
    case 'today':
      return counts.overdue + counts.dueToday
    case 'hot':
      return counts.hotUncontacted
    case 'uncontacted':
      return counts.uncontacted
    case 'overdue':
      return counts.overdue
    case 'stale':
      return counts.stale
    case 'unassigned':
      return counts.unassigned
    case 'site_visits':
      return counts.siteVisitsThisWeek
    case 'cold_pool':
      return counts.coldPool
    case 'active_consultations':
      return counts.activeConsultations
    case 'all':
      return counts.all
    default:
      return null
  }
}
