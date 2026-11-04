import { LeadQualification, LeadWithScore } from '@/types/lead'

export type IntentReason = { label: string; points: number }
export type IntentExplanation = { score: number; label: 'hot' | 'warm' | 'cold'; reasons: IntentReason[] }

const TIMELINE_LABELS: Record<LeadQualification['timeline'], string> = {
  within_3_months: 'Buying within 3 months',
  '3_6_months': 'Buying in 3-6 months',
  '6_12_months': 'Buying in 6-12 months',
  exploring: 'Still exploring',
}

const BUDGET_LABELS: Record<LeadQualification['budgetReady'], string> = {
  yes_full: 'Full budget ready',
  yes_partial: 'Partial budget ready',
  no_still_planning: 'Still planning budget',
  loan_approved: 'Loan approved',
}

const FINANCE_LABELS: Record<LeadQualification['financeType'], string> = {
  self_funded: 'Self funded',
  loan_approved: 'Loan approved',
  loan_not_applied: 'Loan not applied yet',
  unsure: 'Finance unsure',
}

const DECISION_LABELS: Record<LeadQualification['decisionMaker'], string> = {
  myself: 'Sole decision maker',
  spouse_only: 'Spouse decides',
  family_involved: 'Family involved',
  parents_involved: 'Parents involved',
}

export function explainIntentScore(lead: LeadQualification): IntentExplanation {
  const reasons: IntentReason[] = []
  let score = 0

  const add = (label: string, points: number) => {
    score += points
    if (points !== 0) reasons.push({ label, points })
  }

  const timelineScore: Record<LeadQualification['timeline'], number> = {
    within_3_months: 30,
    '3_6_months': 20,
    '6_12_months': 10,
    exploring: 0,
  }
  add(TIMELINE_LABELS[lead.timeline], timelineScore[lead.timeline] ?? 0)

  const budgetScore: Record<LeadQualification['budgetReady'], number> = {
    yes_full: 25,
    loan_approved: 25,
    yes_partial: 15,
    no_still_planning: 0,
  }
  add(BUDGET_LABELS[lead.budgetReady], budgetScore[lead.budgetReady] ?? 0)

  const financeScore: Record<LeadQualification['financeType'], number> = {
    self_funded: 20,
    loan_approved: 20,
    loan_not_applied: 10,
    unsure: 0,
  }
  add(FINANCE_LABELS[lead.financeType], financeScore[lead.financeType] ?? 0)

  const decisionScore: Record<LeadQualification['decisionMaker'], number> = {
    myself: 15,
    spouse_only: 12,
    family_involved: 8,
    parents_involved: 5,
  }
  add(DECISION_LABELS[lead.decisionMaker], decisionScore[lead.decisionMaker] ?? 0)

  if (lead.virtualTourFirst === false) add('Ready for a direct site visit', 5)
  if (lead.familyJoining === true) add('Family joining the visit', 5)

  const label: 'hot' | 'warm' | 'cold' =
    score >= 70 ? 'hot' : score >= 40 ? 'warm' : 'cold'

  return { score, label, reasons }
}

export function calculateIntentScore(lead: LeadQualification): LeadWithScore {
  const explanation = explainIntentScore(lead)
  return {
    ...lead,
    intentScore: explanation.score,
    intentLabel: explanation.label,
  }
}
