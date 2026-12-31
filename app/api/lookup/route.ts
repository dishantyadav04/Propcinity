import { NextResponse } from 'next/server'
import * as Sentry from '@sentry/nextjs'
import { z } from 'zod'
import { getProjectByReraId } from '@/lib/rera/sample-projects'
import type { ReraProjectDossier } from '@/lib/rera/types'
import { searchReraDossiers } from '@/services/rera-dossiers'
import { findPublishedProjectByReraId } from '@/services/projects'
import {
  lookupFullProject,
  MahaReraLookupError,
  tryCachedLookup,
  type FullLookupResult,
} from '@/lib/rera/maharera-live'
import { isSnapshotFresh } from '@/lib/rera/snapshot-freshness'
import { invalidateCache } from '@/lib/server-cache'
import { noStore } from '@/lib/cache-control'
import { checkRateLimit, getClientIp, publicReadLimiter, reraLookupLimiter } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'

const QuerySchema = z.object({
  q: z.string().trim().min(3, 'Enter at least 3 characters (RERA ID or project name)').max(200),
})

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const ERROR_STATUS: Record<MahaReraLookupError['code'], number> = {
  invalid_query: 400,
  not_found: 404,
  captcha_required: 503,
  upstream_error: 502,
}

/** Compact dossier summary for lightweight clients (Chrome extension summarized dossier). */
function projectToSummary(project: ReraProjectDossier) {
  const totalCostEst =
    project.financials.buildingCosts.reduce((s, r) => s + r.estimatedCostInr, 0) +
    project.financials.developmentCost.estimatedCostInr
  const totalCostInc =
    project.financials.buildingCosts.reduce((s, r) => s + r.costIncurredInr, 0) +
    project.financials.developmentCost.costIncurredInr
  const totalCostBal =
    project.financials.buildingCosts.reduce((s, r) => s + r.balanceCostInr, 0) +
    project.financials.developmentCost.balanceCostInr
  const costUtilPct =
    totalCostEst > 0 ? Math.round((totalCostInc / totalCostEst) * 1000) / 10 : 0

  const documentCategories: Record<string, number> = {}
  for (const doc of project.documents) {
    documentCategories[doc.category] = (documentCategories[doc.category] || 0) + 1
  }

  const professionalsByRole: Record<string, number> = {}
  for (const prof of project.professionals) {
    professionalsByRole[prof.role] = (professionalsByRole[prof.role] || 0) + 1
  }

  const changelogByCategory: Record<string, number> = {}
  for (const ev of project.changelog) {
    changelogByCategory[ev.category] = (changelogByCategory[ev.category] || 0) + 1
  }

  const parkingTotal = project.parking.reduce((s, p) => s + Number(p.totalParking || 0), 0)
  const escalatedCount = project.complaints.filter((c) => c.isEscalated).length
  const injunctionCount = project.litigations.filter((l) => l.injunctionPassed).length

  return {
    reraId: project.reraId,
    mahareraViewId: project.mahareraViewId,
    name: project.name,
    status: project.status,
    mahareraCurrentStatus: project.mahareraCurrentStatus,
    projectType: project.projectType,
    fieldCompleteness: project.fieldCompleteness ?? 'full',
    trackingTier: project.trackingTier,
    builderBrand: project.builderBrand,
    promoterRawName: project.promoterRawName,
    promoterOrgType: project.promoterOrgType,
    officialMahaReraUrl: project.officialMahaReraUrl,
    lastSyncedAt: project.lastSyncedAt,
    registrationDate: project.registrationDate,
    originalCompletionDate: project.originalCompletionDate,
    revisedCompletionDate: project.revisedCompletionDate,
    totalBuildings: project.totalBuildings,
    totalUnits: project.totalUnits,
    soldUnits: project.soldUnits,
    address: {
      locality: project.address.locality,
      village: project.address.village,
      taluka: project.address.taluka,
      district: project.address.district,
      pincode: project.address.pincode,
    },
    land: {
      ulbType: project.land.ulbType,
      landAreaSqm: project.land.landAreaSqm,
      totalPermissibleFsiSqm: project.land.totalPermissibleFsiSqm,
      proposedBuiltUpAreaSqm: project.land.proposedBuiltUpAreaSqm,
    },
    constructionProgress: project.constructionProgress.map((b) => ({
      buildingName: b.buildingName,
      wingName: b.wingName,
      overallMilestonePct: b.overallMilestonePct,
      architectName: b.architectName,
      activityCount: b.activities.length,
    })),
    sales: project.sales.map((s) => ({
      buildingName: s.buildingName,
      total: s.total,
      sold: s.sold,
      unsold: s.unsold,
      booked: s.booked,
      mortgaged: s.mortgaged,
    })),
    parkingTotal,
    financialsSummary: {
      estimatedCostInr: totalCostEst,
      costIncurredInr: totalCostInc,
      balanceCostInr: totalCostBal,
      costUtilPct,
      buildingCostCount: project.financials.buildingCosts.length,
      engineerName: project.financials.engineerName,
      designatedBank: {
        bankName: project.financials.designatedBank.bankName,
        branchName: project.financials.designatedBank.branchName,
      },
      encumbranceCount: project.financials.encumbrances.length,
      encumbrances: project.financials.encumbrances.slice(0, 3).map((e) => ({
        lenderName: e.lenderName,
        cersaiDeclared: e.cersaiDeclared,
      })),
    },
    documentsCount: project.documents.length,
    documentCategories,
    complaintsSummary: {
      total: project.complaints.length,
      escalated: escalatedCount,
      recent: project.complaints.slice(0, 4).map((c) => ({
        complaintNo: c.complaintNo,
        complaintType: c.complaintType,
        filingDate: c.filingDate,
        status: c.status,
        isEscalated: c.isEscalated,
      })),
    },
    litigationsSummary: {
      total: project.litigations.length,
      injunctions: injunctionCount,
      recent: project.litigations.slice(0, 3).map((l) => ({
        courtName: l.courtName,
        caseNumber: l.caseNumber,
        year: l.year,
        injunctionPassed: l.injunctionPassed,
      })),
    },
    // Backwards-compatible summary arrays (capped cleanly)
    complaints: project.complaints.slice(0, 25).map((c) => ({ isEscalated: c.isEscalated })),
    litigations: project.litigations
      .slice(0, 25)
      .map((l) => ({ injunctionPassed: l.injunctionPassed })),
    professionalsSummary: {
      total: project.professionals.length,
      byRole: professionalsByRole,
      featured: project.professionals.slice(0, 4).map((p) => ({
        role: p.role,
        entityName: p.entityName || p.name,
        registrationNo: p.registrationNo,
      })),
      sroCount: project.sroMemberships.length,
    },
    changelogCount: project.changelog.length,
    changelogByCategory,
    recentChangelog: project.changelog.slice(0, 4).map((ev) => ({
      date: ev.date,
      category: ev.category,
      severity: ev.severity,
      summary: ev.summary,
      previousValue: ev.previousValue,
      newValue: ev.newValue,
    })),
  }
}

export async function GET(request: Request) {
  const clientIp = getClientIp(request)
  const { searchParams } = new URL(request.url)
  const parsed = QuerySchema.safeParse({ q: searchParams.get('q') || '' })
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_query', message: parsed.error.issues[0]?.message || 'Invalid query' },
      { status: 400, headers: noStore() },
    )
  }

  const q = parsed.data.q
  const refresh = /^(1|true|yes)$/i.test(searchParams.get('refresh') || '')
  const summaryOnly = searchParams.get('view') === 'summary'
  const formatProject = (project: ReraProjectDossier) =>
    summaryOnly ? projectToSummary(project) : project

  async function resolvePropcinityProject(reraId: string) {
    try {
      return await findPublishedProjectByReraId(reraId)
    } catch {
      return null
    }
  }

  async function capturedResponse(capturedMatches: ReraProjectDossier[]) {
    const propcinityProject = await resolvePropcinityProject(capturedMatches[0].reraId)
    return NextResponse.json(
      {
        source: 'maharera_captured',
        project: formatProject(capturedMatches[0]),
        propcinityProject,
        matches: capturedMatches.slice(0, 10).map((item) => ({
          reraId: item.reraId,
          name: item.name,
          promoter: item.promoterRawName,
          district: item.address.district,
        })),
      },
      { headers: noStore() },
    )
  }

  async function liveResponse(result: FullLookupResult) {
    const propcinityProject = await resolvePropcinityProject(result.project.reraId)
    // Whenever a live lookup (from either the Chrome extension or website) updates
    // Supabase `rera_dossiers`, bust the linked Propcinity project detail/list cache
    // so website pages immediately reflect the refreshed RERA dossier too.
    if (propcinityProject && result.source !== 'maharera_captured') {
      void Promise.all([
        invalidateCache(`projects:detail:${propcinityProject.slug}`),
        invalidateCache('projects:list:*'),
      ]).catch(() => {})
    }
    return NextResponse.json(
      {
        source: result.source,
        project: formatProject(result.project),
        propcinityProject,
        matches: result.matches,
        endpointCount: result.endpointCount,
        plannedCount: result.plannedCount,
        failedCount: result.failedCount,
      },
      { headers: noStore() },
    )
  }

  function errorResponse(code: MahaReraLookupError['code'], message: string) {
    return NextResponse.json(
      { error: code, message },
      { status: ERROR_STATUS[code], headers: noStore() },
    )
  }

  // Redis cache shortcut: fresh/SWR hits and brief cached errors never touch the rate limiter,
  // Supabase search, or upstream MahaRERA. Only genuine cache misses proceed below.
  if (!refresh) {
    const cached = await tryCachedLookup(q)
    if (cached) {
      if (cached.kind === 'hit') return await liveResponse(cached.result)
      return errorResponse(cached.error.code, cached.error.message)
    }
  }

  const readRl = await checkRateLimit(publicReadLimiter, `rera-lookup-read:${clientIp}`)
  if (readRl.limited) {
    return NextResponse.json(
      { error: 'rate_limited', message: 'Too many requests. Please try again shortly.' },
      {
        status: 429,
        headers: {
          ...noStore(),
          ...(readRl.retryAfter ? { 'Retry-After': String(readRl.retryAfter) } : {}),
        },
      },
    )
  }

  // Always check the stored index first so refreshes can reuse the cached mahareraViewId
  // and skip the directory HTML scrape.
  let storedMatches: ReraProjectDossier[] = []
  try {
    storedMatches = await searchReraDossiers(q)
  } catch (err) {
    logger.error('[api/lookup] stored search failed:', { detail: err })
    Sentry.captureException(err)
  }

  if (!refresh) {
    if (
      storedMatches.length > 0 &&
      isSnapshotFresh(
        storedMatches[0].lastSyncedAt,
        Date.now(),
        storedMatches[0].fieldCompleteness,
      )
    ) {
      return await capturedResponse(storedMatches)
    }

    // Bundled rich sample fixtures for their exact IDs.
    const localMatch = getProjectByReraId(q)
    if (localMatch) {
      const propcinityProject = await resolvePropcinityProject(localMatch.reraId)
      return NextResponse.json(
        {
          source: 'sample',
          project: formatProject(localMatch),
          propcinityProject,
          matches: [
            {
              reraId: localMatch.reraId,
              name: localMatch.name,
              promoter: localMatch.promoterRawName,
              district: localMatch.address.district,
            },
          ],
        },
        { headers: noStore() },
      )
    }
  }

  // Live MahaRERA fan-out is expensive: already-stored fresh dossiers and sample fixtures
  // never reach this limit; only live lookups/refreshes count against it.
  const { limited, retryAfter } = await checkRateLimit(
    reraLookupLimiter,
    `rera-lookup:${clientIp}`,
  )
  if (limited) {
    if (!refresh && storedMatches.length > 0) return await capturedResponse(storedMatches)
    return NextResponse.json(
      {
        error: 'rate_limited',
        message: 'Please wait a few seconds before making another live MahaRERA lookup.',
      },
      {
        status: 429,
        headers: {
          ...noStore(),
          ...(retryAfter ? { 'Retry-After': String(retryAfter) } : {}),
        },
      },
    )
  }

  try {
    // One step: resolve the RERA number / name, then fetch every dossier section from the
    // MahaRERA public API (through api-anything) and persist the complete snapshot in Supabase.
    const result = await lookupFullProject(q, {
      refresh,
      storedFallback: storedMatches[0] ?? null,
    })
    return await liveResponse(result)
  } catch (err) {
    // If a stored snapshot exists but the live refresh failed, keep serving what we have.
    if (!refresh && storedMatches.length > 0) {
      return await capturedResponse(storedMatches)
    }
    if (err instanceof MahaReraLookupError) {
      if (err.code === 'upstream_error') Sentry.captureException(err)
      return errorResponse(err.code, err.message)
    }
    logger.error('[api/lookup] unexpected upstream error:', { detail: err })
    Sentry.captureException(err)
    return NextResponse.json(
      {
        error: 'upstream_error',
        message: 'Failed to query MahaRERA public directory.',
      },
      { status: 502, headers: noStore() },
    )
  }
}
