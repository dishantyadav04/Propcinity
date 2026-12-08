// Client-safe PostHog event tracking functions
// All functions are fire-and-forget — never await these
// Uses the posthog-js singleton directly (same instance as PostHogProvider)
// PostHog's internal opt-in/opt-out state handles consent — no manual gate needed.

import posthog from 'posthog-js'

function track(event: string, properties?: Record<string, unknown>): void {
  if (typeof window === 'undefined') return
  if (!posthog.__loaded) return
  posthog.capture(event, properties)
}

export function trackConsultationStarted(data: {
  projectId: string
  triggerSource: string
}): void {
  track('consultation_started', data)
}

export function trackAIQuestionAsked(data: {
  projectId: string
  questionType: string
}): void {
  track('ai_question_asked', data)
}

export function trackEMICalculated(data: {
  projectId: string
}): void {
  track('emi_calculated', data)
}

export function trackProfileStepCompleted(data: {
  stepId: string
  paymentMode: 'loan' | 'cash'
  propertyType: 'flat' | 'house' | 'land'
}): void {
  track('decision_profile_step_completed', data)
}

export function trackBudgetReadinessViewed(data: {
  paymentMode: 'loan' | 'cash'
  readinessStatus: 'green' | 'amber' | 'red'
}): void {
  track('budget_readiness_viewed', data)
}

export function trackShortlistViewed(data: {
  count: number
}): void {
  track('shortlist_viewed', data)
}

export function trackDecisionRoomOpened(data: {
  projectCount: number
}): void {
  track('decision_room_opened', data)
}

export function trackCaseCreated(data: {
  paymentMode: 'loan' | 'cash'
  propertyType: 'flat' | 'house' | 'land'
  assigned: boolean
}): void {
  track('consulting_case_created', data)
}

export function trackVerificationAcknowledged(data: {
  verificationStatus: 'green' | 'amber' | 'red'
}): void {
  track('verification_acknowledged', data)
}
