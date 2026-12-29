import { z } from 'zod'
import type { ReraProjectDossier } from '@/lib/rera/types'
import { normalizeMahaCritiPayload } from '@/lib/rera/mahacriti-normalizer'

export const RERA_ID_RE = /^[A-Z0-9]{4,24}$/

export const CaptureEnvelopeSchema = z.object({
  reraId: z.string().trim().transform((v) => v.toUpperCase()).refine((v) => RERA_ID_RE.test(v), 'Invalid RERA ID'),
  capturedAt: z.string().refine((v) => Number.isFinite(Date.parse(v)), 'Invalid capturedAt ISO timestamp'),
  source: z.enum(['manual-capture', 'vendor-feed', 'admin-upload']).default('manual-capture'),
  mahareraViewId: z.number().nullable().optional(),
  officialUrl: z
    .string()
    .url()
    .refine((v) => /^https?:\/\//i.test(v), 'Official URL must use http:// or https://')
    .optional()
    .or(z.literal(''))
    .transform((v) => (v ? v : undefined)),
  notes: z.string().max(1000).optional(),
  rawPayload: z.record(z.string(), z.unknown()).default({}),
  dossierOverrides: z.record(z.string(), z.unknown()).optional(),
})

export type CaptureEnvelope = z.infer<typeof CaptureEnvelopeSchema>

export function normalizeReraId(reraId: string): string | null {
  const id = reraId.trim().toUpperCase()
  return RERA_ID_RE.test(id) ? id : null
}

/** True when last sync is missing or older than maxDays (default 7 for weekly refresh). */
export function isReraStale(
  capturedAt: string | null | undefined,
  now: Date = new Date(),
  maxDays = 7,
): boolean {
  if (!capturedAt) return true
  const ms = Date.parse(capturedAt)
  if (!Number.isFinite(ms)) return true
  const ageDays = (now.getTime() - ms) / (1000 * 60 * 60 * 24)
  return ageDays > maxDays
}

export function daysSinceSync(
  capturedAt: string | null | undefined,
  now: Date = new Date(),
): number | null {
  if (!capturedAt) return null
  const ms = Date.parse(capturedAt)
  if (!Number.isFinite(ms)) return null
  return Math.max(0, Math.floor((now.getTime() - ms) / (1000 * 60 * 60 * 24)))
}

/** Parses a capture file's JSON text, returning null when invalid. */
export function parseCaptureEnvelope(text: string): CaptureEnvelope | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  const result = CaptureEnvelopeSchema.safeParse(parsed)
  return result.success ? result.data : null
}

/** Normalizes a captured envelope into the dossier shape used by the UI. */
export function captureToDossier(capture: CaptureEnvelope): ReraProjectDossier {
  const overrides = (capture.dossierOverrides ?? {}) as Partial<ReraProjectDossier>

  const fallback: Partial<ReraProjectDossier> = {
    reraId: capture.reraId.toUpperCase(),
    mahareraViewId: capture.mahareraViewId ?? 0,
    officialMahaReraUrl:
      capture.officialUrl ??
      (capture.mahareraViewId
        ? `https://maharerait.maharashtra.gov.in/public/project/view/${capture.mahareraViewId}`
        : 'https://www.maharera.maharashtra.gov.in/projects-search-result'),
    isSampleData: false,
    trackingTier: 'weekly',
    lastSyncedAt: capture.capturedAt,
    sourceLabel:
      capture.source === 'vendor-feed'
        ? 'Synced weekly from an authorized MahaRERA data feed.'
        : 'Synced weekly from the official MahaRERA / MahaCRITI portal during an admin verification session. Fields not disclosed remain empty.',
    ...overrides,
  }

  const dossier = normalizeMahaCritiPayload(capture.rawPayload, fallback)

  return {
    ...dossier,
    ...overrides,
    isSampleData: false,
    fieldCompleteness: 'full',
    trackingTier: overrides.trackingTier ?? 'weekly',
    lastSyncedAt: capture.capturedAt,
  }
}

/** Computes average construction milestone % across buildings, or null if unreported. */
export function averageConstructionPct(dossier: ReraProjectDossier): number | null {
  const pcts = dossier.constructionProgress
    .map((b) => b.overallMilestonePct)
    .filter((v) => Number.isFinite(v) && v >= 0)
  if (pcts.length === 0) return null
  const avg = pcts.reduce((sum, v) => sum + v, 0) / pcts.length
  return Math.round(avg * 100) / 100
}
