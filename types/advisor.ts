export const STAFF_ROLES = [
  'advisor',
  'senior_advisor',
  'legal_reviewer',
  'finance_consultant',
] as const
export type StaffRole = (typeof STAFF_ROLES)[number]

export const SPECIALISATIONS = [
  'flat',
  'house',
  'land',
  'loan',
  'cash',
  'investor',
] as const
export type Specialisation = (typeof SPECIALISATIONS)[number]

export const CASE_STAGES = [
  'assigned',
  'intro',
  'explore',
  'recommend',
  'pre_approval',
  'verification',
  'negotiate',
  'book',
  'loan_or_plan',
  'agreement',
  'tracking',
  'handover',
  'after_sale',
  'closed',
  'lost',
] as const
export type CaseStage = (typeof CASE_STAGES)[number]

export const OPEN_CASE_STAGES: CaseStage[] = CASE_STAGES.filter(
  (s) => s !== 'closed' && s !== 'lost',
)

export interface AdvisorProfile {
  id: string
  user_id: string | null
  name: string
  email: string | null
  phone: string | null
  staff_role: StaffRole
  languages: string[]
  cities: string[]
  specialisations: Specialisation[]
  budget_min: number | null
  budget_max: number | null
  max_active_cases: number
  bio?: string | null
  photo_url?: string | null
  is_active: boolean
  invited_at: string | null
  onboarded_at: string | null
  open_cases?: number
}

export interface CaseRecord {
  id: string
  buyer_id: string
  advisor_id: string | null
  source_lead_id?: string | null
  stage: CaseStage
  payment_mode: 'loan' | 'cash' | null
  property_type: 'flat' | 'house' | 'land' | null
  city: string | null
  language: string | null
  budget_min: number | null
  budget_max: number | null
  accepted_at: string | null
  summary: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface VerificationFinding {
  category: 'title' | 'approvals' | 'rera' | 'agreement' | 'locality_risk'
  label: string
  status: 'green' | 'amber' | 'red'
  summary: string
  aiNote?: string
}

export interface VerificationSummaryRecord {
  id: string
  case_id: string
  project_id: string
  status: 'pending' | 'green' | 'amber' | 'red'
  findings: VerificationFinding[]
  locality_flags: Array<{
    category: string
    severity: 'green' | 'amber' | 'red'
    summary: string
    source: string
    updatedAt: string
  }>
  advocate_notes?: string | null
  signed_off_by: string | null
  signed_off_at: string | null
  buyer_acknowledged_at: string | null
  created_at: string
  updated_at?: string
}

export interface CaseEventRecord {
  id: string
  case_id: string
  actor_type: 'buyer' | 'advisor' | 'admin' | 'system'
  actor_id?: string | null
  kind: string
  payload: Record<string, unknown>
  visible_to_buyer: boolean
  created_at: string
}

export interface CaseMessageRecord {
  id: string
  case_id: string
  sender_type: 'buyer' | 'advisor' | 'ai'
  sender_id: string | null
  body: string
  created_at: string
}
