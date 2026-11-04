import { LeadQualification } from '@/types/lead'
import { IntentExplanation, explainIntentScore } from '@/services/leads'

export type LeadScoreRow = {
  timeline?: string | null
  budget_ready?: string | null
  finance_type?: string | null
  decision_maker?: string | null
  purpose?: string | null
  virtual_tour_first?: boolean | null
  family_joining?: boolean | null
  project_id?: string | null
  name?: string | null
  phone?: string | null
  email?: string | null | null
}

const TIMELINES = ['within_3_months', '3_6_months', '6_12_months', 'exploring'] as const
const BUDGETS = ['yes_full', 'yes_partial', 'no_still_planning', 'loan_approved'] as const
const FINANCE = ['self_funded', 'loan_approved', 'loan_not_applied', 'unsure'] as const
const DECISIONS = ['myself', 'family_involved', 'spouse_only', 'parents_involved'] as const
const PURPOSES = ['self_use', 'investment', 'both'] as const

function pick<T extends readonly string[]>(values: T, value: string | null | undefined, fallback: T[number]): T[number] {
  return values.includes(value as T[number]) ? (value as T[number]) : fallback
}

export function mapDbLeadToQualification(row: LeadScoreRow): LeadQualification {
  return {
    projectId: row.project_id ?? '',
    name: row.name ?? '',
    phone: row.phone ?? '',
    email: row.email ?? undefined,
    timeline: pick(TIMELINES, row.timeline, 'exploring'),
    budgetReady: pick(BUDGETS, row.budget_ready, 'no_still_planning'),
    financeType: pick(FINANCE, row.finance_type, 'unsure'),
    decisionMaker: pick(DECISIONS, row.decision_maker, 'family_involved'),
    purpose: pick(PURPOSES, row.purpose, 'self_use'),
    virtualTourFirst: row.virtual_tour_first ?? undefined,
    familyJoining: row.family_joining ?? undefined,
  }
}

export function explainDbLeadScore(row: LeadScoreRow): IntentExplanation {
  return explainIntentScore(mapDbLeadToQualification(row))
}
