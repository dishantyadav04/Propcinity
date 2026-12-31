import { registerJobHandler } from '@/lib/job-queue'
import { sendBuyerConfirmation, sendOpsAlert } from '@/lib/resend'

export const JOB_TYPES = {
  LEAD_NOTIFY_QUALIFIED: 'lead.notify_qualified',
  LEAD_NOTIFY_CALLBACK: 'lead.notify_callback',
  RERA_REFRESH_DOSSIER: 'rera.refresh_dossier',
} as const

export interface LeadNotificationJobPayload {
  buyer: {
    name: string
    email?: string
    phone: string
    projectName: string
    preferredDate: string
    preferredTime: string
    bookingRef: string
  }
  ops: {
    name: string
    phone: string
    projectName: string
    intentLabel: 'hot' | 'warm' | 'cold'
    intentScore: number
    timeline: string
    budgetReady: string
    financeType: string
    decisionMaker: string
    preferredDate?: string
    preferredTime?: string
    familyJoining?: boolean
    bookingRef: string
  }
}

export interface ReraRefreshJobPayload {
  reraId: string
  refreshStale?: boolean
}

let registered = false

/**
 * Idempotently registers all durable background job handlers.
 * Heavy upstream modules (MahaRERA / api-anything) are lazy-loaded only when a RERA job
 * executes so lead/API routes never pay their cold-start import cost.
 */
export function ensureJobHandlersRegistered(): void {
  if (registered) return
  registered = true

  const handleLeadNotify = async (payload: LeadNotificationJobPayload) => {
    await Promise.all([
      sendBuyerConfirmation(payload.buyer),
      sendOpsAlert(payload.ops),
    ])
  }

  registerJobHandler<LeadNotificationJobPayload>(JOB_TYPES.LEAD_NOTIFY_QUALIFIED, handleLeadNotify)
  registerJobHandler<LeadNotificationJobPayload>(JOB_TYPES.LEAD_NOTIFY_CALLBACK, handleLeadNotify)

  registerJobHandler<ReraRefreshJobPayload>(JOB_TYPES.RERA_REFRESH_DOSSIER, async (payload) => {
    const reraId = payload.reraId
    if (!reraId) return

    const [{ getReraDossier }, { isWebsiteProjectReraFresh }, { lookupFullProject }] =
      await Promise.all([
        import('@/services/rera-dossiers'),
        import('@/lib/rera/snapshot-freshness'),
        import('@/lib/rera/maharera-live'),
      ])

    const stored = await getReraDossier(reraId)
    if (
      stored &&
      isWebsiteProjectReraFresh(stored.lastSyncedAt, Date.now(), stored.fieldCompleteness)
    ) {
      return
    }
    if (stored && !payload.refreshStale) return

    await lookupFullProject(reraId, {
      refresh: Boolean(stored),
      storedFallback: stored,
    })
  })
}
