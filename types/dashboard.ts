export interface RecentLead {
  id: string
  name: string
  phone: string | null
  status: string
  intent_label: 'hot' | 'warm' | 'cold' | null
  created_at: string
  projects: { name: string } | null
}

export interface LeadAggregates {
  total: number
  hot: number
  warm: number
  cold: number
  new7d: number
  uncontacted: number
  hotUncontacted: number
  overdue: number
  dueToday: number
  unassigned: number
  siteVisitsThisWeek: number
  won: number
  lost: number
  pipeline: Record<string, number>
}

export interface DashboardStats {
  projects: number
  builders: number
  users: number
  unreadContact: number
  leads: LeadAggregates
  recentLeads: RecentLead[]
}
