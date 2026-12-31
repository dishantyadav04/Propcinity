import { NextRequest, NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { z } from 'zod'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { noStore } from '@/lib/cache-control'
import { invalidateCache } from '@/lib/server-cache'
import { reraCacheKeys } from '@/lib/cache-keys'
import { logAdminAction } from '@/lib/admin-audit-server'
import { RERA_ID_RE } from '@/lib/rera/capture-format'
import {
  buildDossierFromPublicMatch,
  lookupComplaintCount,
} from '@/lib/rera/maharera-lookup'
import { normalizeMahaCritiPayload } from '@/lib/rera/mahacriti-normalizer'
import { fetchMahaReraProject } from '@/lib/rera/maharera-any'
import { lookupDirectoryCached } from '@/lib/rera/maharera-live'
import { setCachedViewId } from '@/lib/rera/rera-cache'
import { adminSaveReraDossier } from '@/services/rera-dossiers'
import { parseSafeOutboundUrl, safeOutboundFetch } from '@/lib/ssrf'
import type { ReraProjectDossier } from '@/lib/rera/types'
import { logger } from '@/lib/logger'

export const maxDuration = 60

const unauth = () => NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: noStore() })

const FetchRequestSchema = z.object({
  reraId: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => RERA_ID_RE.test(v), 'Enter a valid MahaRERA ID (e.g. P52100018788)'),
})

/**
 * POST /api/admin/rera/fetch
 * Admin-triggered direct fetch from MahaRERA public directory (and optional licensed
 * B2B vendor feed via RERA_VENDOR_API_URL + RERA_VENDOR_API_KEY).
 * Stops immediately if MahaRERA presents a CAPTCHA gate — never bypasses CAPTCHAs.
 */
export async function POST(request: NextRequest) {
  if (!(await isAdminAuthenticated(request))) return unauth()

  const body = await request.json().catch(() => null)
  const parsed = FetchRequestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid RERA ID' },
      { status: 400, headers: noStore() },
    )
  }

  const { reraId } = parsed.data
  const nowIso = new Date().toISOString()

  try {
    let dossier: ReraProjectDossier | null = null
    let source: 'vendor-feed' | 'admin-upload' = 'admin-upload'
    let sourceLabel: 'licensed_vendor' | 'maharera_public_live' = 'maharera_public_live'
    let rawEnvelope: Record<string, unknown> | null = null
    let capturedAt = nowIso

    // 1. Optional licensed vendor feed first (returns full MahaCRITI structure when configured).
    const vendorUrl = process.env.RERA_VENDOR_API_URL?.trim()
    const vendorKey = process.env.RERA_VENDOR_API_KEY?.trim()
    const safeVendorBase = vendorUrl ? parseSafeOutboundUrl(vendorUrl) : null
    if (vendorUrl && !safeVendorBase) {
      logger.warn('[admin/rera/fetch] Blocked unsafe RERA_VENDOR_API_URL (must be public HTTPS)')
    }
    if (safeVendorBase && vendorKey) {
      try {
        const targetUrl = `${safeVendorBase.toString().replace(/\/$/, '')}/${encodeURIComponent(reraId)}`
        const vRes = await safeOutboundFetch(
          targetUrl,
          {
            headers: { Authorization: `Bearer ${vendorKey}`, Accept: 'application/json' },
            signal: AbortSignal.timeout(15000),
            cache: 'no-store',
          },
        )
        if (vRes.ok) {
          const vJson = (await vRes.json()) as Record<string, unknown>
          if (vJson.getProjectGeneralDetailsByProjectId || vJson.__domSnapshot) {
            dossier = normalizeMahaCritiPayload(vJson, {
              reraId,
              lastSyncedAt: nowIso,
              trackingTier: 'weekly',
              isSampleData: false,
              fieldCompleteness: 'full',
              sourceLabel: 'Synced from authorized MahaRERA vendor feed.',
            })
          } else if (vJson.reraId && vJson.name) {
            dossier = {
              ...(vJson as unknown as ReraProjectDossier),
              reraId,
              lastSyncedAt: nowIso,
              isSampleData: false,
              fieldCompleteness: 'full',
            }
          }
          if (dossier) {
            source = 'vendor-feed'
            sourceLabel = 'licensed_vendor'
          }
        }
      } catch {
        // Fall through to live public MahaRERA directory lookup
      }
    }

    // 2. Public MahaRERA directory lookup (never solves or bypasses CAPTCHA).
    if (!dossier) {
      const { matches, blockedByCaptcha } = await lookupDirectoryCached(reraId)
      if (blockedByCaptcha) {
        return NextResponse.json(
          {
            error: 'captcha_required',
            message:
              "MahaRERA's directory is showing a CAPTCHA gate right now, so the automated lookup was paused. Try again shortly.",
          },
          { status: 503, headers: noStore() },
        )
      }

      const exactMatch = matches.find((m) => m.reraId.toUpperCase() === reraId)
      const match = exactMatch ?? matches[0]
      if (!match) {
        return NextResponse.json(
          {
            error: 'not_found',
            message: `No MahaRERA listing found for ${reraId}.`,
          },
          { status: 404, headers: noStore() },
        )
      }
      if (match.viewId !== null) {
        await setCachedViewId(match.reraId, match.viewId)
      }

      // 2a. Full statutory dossier through MahaRERA's public project API (api-anything, no CAPTCHA).
      if (exactMatch && exactMatch.viewId !== null) {
        try {
          const full = await fetchMahaReraProject({
            viewId: exactMatch.viewId,
            reraIdHint: reraId,
          })
          if (full.reraId === reraId) {
            dossier = full.dossier
            rawEnvelope = full.envelope as unknown as Record<string, unknown>
            capturedAt = full.envelope.capturedAt
          }
        } catch (liveErr) {
          logger.warn(`[admin/rera/fetch] full public API fetch failed for ${reraId}, falling back to directory summary:`, { detail: liveErr instanceof Error ? liveErr.message : liveErr })
        }
      }

      // 2b. Fallback: partial dossier from the public directory listing.
      if (!dossier) {
        const complaintCount = await lookupComplaintCount(match.name)
        dossier = buildDossierFromPublicMatch(match, complaintCount)
      }
    }

    const result = await adminSaveReraDossier(dossier, {
      capturedAt,
      source,
      rawEnvelope,
    })

    await Promise.all(reraCacheKeys(result.reraId).map((key) => invalidateCache(key)))

    await logAdminAction(request, {
      action: 'rera_dossier.fetched',
      entityType: 'rera_dossier',
      entityId: result.reraId,
      summary: `Fetched RERA dossier ${result.reraId} (${sourceLabel})`,
      meta: {
        source: sourceLabel,
        fieldCompleteness: dossier.fieldCompleteness ?? 'full',
        changesCount: result.changesCount,
        snapshotCount: result.snapshotCount,
      },
    })

    return NextResponse.json(
      {
        result,
        source: sourceLabel,
        fieldCompleteness: dossier.fieldCompleteness ?? 'full',
      },
      { status: 200, headers: noStore() },
    )
  } catch (err) {
    logger.error('[admin/rera/fetch] error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json(
      {
        error: 'upstream_error',
        message: err instanceof Error ? err.message : 'Failed to fetch from MahaRERA.',
      },
      { status: 502, headers: noStore() },
    )
  }
}
