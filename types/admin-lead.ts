import type { FinanceSnapshot } from '@/lib/finance-snapshot'

export type LeadIntent = 'hot' | 'warm' | 'cold'

export type LeadStatus =
  | 'new'
  | 'contacted'
  | 'site_visit_scheduled'
  | 'site_visit_done'
  | 'qualified'
  | 'negotiating'
  | 'closed_won'
  | 'closed_lost'
  | 'rejected'

export type LeadActivityType =
  | 'note'
  | 'call'
  | 'whatsapp'
  | 'email'
  | 'status_change'
  | 'assignment'
  | 'follow_up'
  | 'site_visit'
  | 'system'
  | 'consultation_cancelled'
  | 'consultation_rescheduled'

export type LeadActivityOutcome =
  | 'connected'
  | 'no_answer'
  | 'busy'
  | 'wrong_number'
  | 'callback_requested'
  | 'not_interested'

export type LeadFollowUpFilter = 'overdue' | 'today' | 'week' | 'none'
export type LeadSort = 'priority' | 'newest' | 'oldest' | 'score' | 'follow_up' | 'last_contacted'
export type LeadScope = 'active' | 'closed' | 'all'

export interface Advisor {
  id: string
  name: string
  phone: string | null
  email: string | null
  is_active: boolean
  can_access_loan?: boolean
  can_access_property?: boolean
  visibility_scope?: 'assigned_only' | 'team_pool'
  portal_status?: 'uninvited' | 'invited' | 'active' | 'locked'
  totp_enabled?: boolean
  totp_enabled_at?: string | null
  last_login_at?: string | null
  created_at: string
}

export interface AdminLeadProject {
  name: string
  location: string | null
  city: string | null
}

export interface AdminLead {
  id: string
  booking_ref: string | null
  user_id: string | null
  name: string
  phone: string | null
  email: string | null
  project_id: string | null
  status: LeadStatus
  intent_label: LeadIntent | null
  intent_score: number | null
  journey_stage: string | null
  trigger_source: string | null
  created_at: string
  assigned_to: string | null
  assigned_at: string | null
  first_contacted_at: string | null
  last_contacted_at: string | null
  next_follow_up_at: string | null
  status_changed_at: string | null
  lost_reason: string | null
  site_visit_at: string | null
  closed_value: number | null
  cancelled_at: string | null
  cancel_reason: string | null
  reschedule_count: number
  phone_normalized: string | null
  projects: AdminLeadProject | null
  advisors: { id: string; name: string } | null
  timeline: string | null
  budget_ready: string | null
  finance_type: string | null
  decision_maker: string | null
  purpose: string | null
  preferred_date: string | null
  preferred_time: string | null
  family_joining: boolean | null
  weekend_preferred: boolean | null
  virtual_tour_first: boolean | null
  city: string | null
  budget_min: number | null
  budget_max: number | null
  is_open_budget: boolean | null
  bhk_types: string[] | null
  sub_locations: string[] | null
  property_type: string[] | null
  preferences: string[] | null
  finance_snapshot?: FinanceSnapshot | null
  finance_consent_at?: string | null
  requested_loan_amount?: number | null
  bank_product_id?: string | null
  chosen_bank?: string | null
  loan_products?: {
    id: string
    product_type: string
    banks?: { name: string } | null
  } | null
}

export interface LeadActivity {
  id: string
  lead_id: string
  type: LeadActivityType
  outcome: LeadActivityOutcome | null
  body: string | null
  meta: Record<string, unknown>
  actor_id: string | null
  actor_name: string | null
  created_at: string
}

export interface LeadDetail extends AdminLead {
  activities: LeadActivity[]
  related: AdminLead[]
}

export interface LeadCounts {
  all: number
  coldPool: number
  activeConsultations: number
  uncontacted: number
  hotUncontacted: number
  overdue: number
  stale: number
  dueToday: number
  unassigned: number
  siteVisitsThisWeek: number
}

export type LeadListResponse = {
  leads: AdminLead[]
  total: number
  page: number
  pageSize: number
}
