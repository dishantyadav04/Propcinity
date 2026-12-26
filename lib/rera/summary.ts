import type { Project, ReraDossierSummary } from '@/types/project'
import type { ReraProjectDossier } from '@/lib/rera/types'
import { averageConstructionPct, normalizeReraId } from '@/lib/rera/capture-format'
import { computePossessionDelta } from '@/lib/rera/format'

export interface ReraDossierDbRow {
  rera_id: string
  status?: string | null
  registration_date?: string | null
  original_completion_date?: string | null
  revised_completion_date?: string | null
  total_units?: number | null
  sold_units?: number | null
  complaints_count?: number | null
  litigations_count?: number | null
  construction_pct?: number | null
  captured_at?: string | null
  dossier?: Partial<ReraProjectDossier> | null
  changelog?: ReraProjectDossier['changelog'] | null
}

/** Severity rank for aggregating multi-phase RERA registrations (higher = worse). */
const STATUS_SEVERITY: Record<string, number> = {
  revoked: 5,
  'de-registered': 5,
  deregistered: 5,
  'under abeyance': 4,
  lapsed: 3,
  expired: 3,
  active: 1,
  completed: 0,
}

function statusSeverity(status: string | null | undefined): number {
  if (!status) return 2
  const key = status.toLowerCase().trim()
  if (key in STATUS_SEVERITY) return STATUS_SEVERITY[key]
  if (key.includes('revok') || key.includes('de-register')) return 5
  if (key.includes('abeyance')) return 4
  if (key.includes('laps') || key.includes('expir')) return 3
  if (key.includes('complet')) return 0
  if (key.includes('activ') || key.includes('register')) return 1
  return 2
}

/** Extract unique normalized RERA IDs from a project's primary ID and multi-phase registrations. */
export function collectProjectReraIds(
  project: Pick<Project, 'reraId' | 'reraRegistrations'>,
): string[] {
  const ids = new Set<string>()
  if (project.reraId) {
    const norm = normalizeReraId(project.reraId)
    if (norm) ids.add(norm)
  }
  for (const reg of project.reraRegistrations ?? []) {
    if (reg?.reraId) {
      const norm = normalizeReraId(reg.reraId)
      if (norm) ids.add(norm)
    }
  }
  return Array.from(ids)
}

function extractFinancialMetrics(
  financials?: ReraProjectDossier['financials'] | null,
): {
  encumbranceCount: number
  costIncurredRatio: number | null
  financialWorkDonePct: number | null
} {
  if (!financials) {
    return { encumbranceCount: 0, costIncurredRatio: null, financialWorkDonePct: null }
  }
  const encumbranceCount = Array.isArray(financials.encumbrances) ? financials.encumbrances.length : 0

  let estTotal = 0
  let incurredTotal = 0
  let weightedWorkDone = 0
  let weightSum = 0

  for (const b of financials.buildingCosts ?? []) {
    if (Number.isFinite(b.estimatedCostInr) && b.estimatedCostInr > 0) {
      estTotal += b.estimatedCostInr
      if (Number.isFinite(b.costIncurredInr) && b.costIncurredInr >= 0) {
        incurredTotal += b.costIncurredInr
      }
      if (Number.isFinite(b.workDonePct) && b.workDonePct >= 0) {
        weightedWorkDone += b.workDonePct * b.estimatedCostInr
        weightSum += b.estimatedCostInr
      }
    }
  }

  const dev = financials.developmentCost
  if (dev && Number.isFinite(dev.estimatedCostInr) && dev.estimatedCostInr > 0) {
    estTotal += dev.estimatedCostInr
    if (Number.isFinite(dev.costIncurredInr) && dev.costIncurredInr >= 0) {
      incurredTotal += dev.costIncurredInr
    }
    if (Number.isFinite(dev.workDonePct) && dev.workDonePct >= 0) {
      weightedWorkDone += dev.workDonePct * dev.estimatedCostInr
      weightSum += dev.estimatedCostInr
    }
  }

  const costIncurredRatio =
    estTotal > 0 ? Math.round((incurredTotal / estTotal) * 1000) / 1000 : null
  const financialWorkDonePct =
    weightSum > 0 ? Math.round((weightedWorkDone / weightSum) * 10) / 10 : null

  return { encumbranceCount, costIncurredRatio, financialWorkDonePct }
}

/** Build a compact, scoring-ready summary from a full MahaRERA dossier. */
export function summarizeReraDossier(dossier: ReraProjectDossier): ReraDossierSummary {
  const delta = computePossessionDelta(
    dossier.originalCompletionDate || '',
    dossier.revisedCompletionDate || '',
  )
  const totalUnits = Number.isFinite(dossier.totalUnits) && dossier.totalUnits > 0 ? dossier.totalUnits : null
  const soldUnits =
    totalUnits !== null && Number.isFinite(dossier.soldUnits) && dossier.soldUnits >= 0
      ? Math.min(dossier.soldUnits, totalUnits)
      : null
  const salesPct =
    totalUnits !== null && soldUnits !== null
      ? Math.round((soldUnits / totalUnits) * 1000) / 10
      : null

  const complaints = Array.isArray(dossier.complaints) ? dossier.complaints : []
  const escalatedComplaintsCount = complaints.filter(
    (c) => c.isEscalated || c.complaintType === 'Non-Compliance' || c.complaintType === 'Execution',
  ).length

  const litigations = Array.isArray(dossier.litigations) ? dossier.litigations : []
  const hasInjunction = litigations.some((l) => l.injunctionPassed === true)

  const docCategories = new Set(
    (Array.isArray(dossier.documents) ? dossier.documents : [])
      .map((d) => d.category)
      .filter(Boolean),
  )

  const criticalChangelogCount = (Array.isArray(dossier.changelog) ? dossier.changelog : []).filter(
    (e) => e.severity === 'critical',
  ).length

  const { encumbranceCount, costIncurredRatio, financialWorkDonePct } = extractFinancialMetrics(
    dossier.financials,
  )

  return {
    reraId: dossier.reraId.toUpperCase(),
    status: dossier.status || null,
    registrationDate: dossier.registrationDate || null,
    originalCompletionDate: dossier.originalCompletionDate || null,
    revisedCompletionDate: dossier.revisedCompletionDate || null,
    extensionMonths: delta.isExtended ? delta.months : 0,
    totalUnits,
    soldUnits,
    salesPct,
    constructionPct: averageConstructionPct(dossier),
    complaintsCount: complaints.length,
    escalatedComplaintsCount,
    litigationsCount: litigations.length,
    hasInjunction,
    encumbranceCount,
    costIncurredRatio,
    financialWorkDonePct,
    statutoryDocCategories: docCategories.size,
    criticalChangelogCount,
    fieldCompleteness: dossier.fieldCompleteness ?? 'full',
    lastSyncedAt: dossier.lastSyncedAt ?? null,
  }
}

/** Build a compact summary directly from a `rera_dossiers` database row. */
export function summarizeReraDbRow(row: ReraDossierDbRow): ReraDossierSummary {
  const dossier = row.dossier && typeof row.dossier === 'object' ? row.dossier : null
  const originalCompletionDate = row.original_completion_date ?? dossier?.originalCompletionDate ?? null
  const revisedCompletionDate = row.revised_completion_date ?? dossier?.revisedCompletionDate ?? null
  const delta = computePossessionDelta(originalCompletionDate || '', revisedCompletionDate || '')

  const rawTotal = row.total_units ?? dossier?.totalUnits ?? null
  const totalUnits = typeof rawTotal === 'number' && Number.isFinite(rawTotal) && rawTotal > 0 ? rawTotal : null
  const rawSold = row.sold_units ?? dossier?.soldUnits ?? null
  const soldUnits =
    totalUnits !== null && typeof rawSold === 'number' && Number.isFinite(rawSold) && rawSold >= 0
      ? Math.min(rawSold, totalUnits)
      : null
  const salesPct =
    totalUnits !== null && soldUnits !== null
      ? Math.round((soldUnits / totalUnits) * 1000) / 10
      : null

  const complaints = Array.isArray(dossier?.complaints) ? dossier.complaints : []
  const complaintsCount = Math.max(
    typeof row.complaints_count === 'number' && Number.isFinite(row.complaints_count) ? row.complaints_count : 0,
    complaints.length,
  )
  const escalatedComplaintsCount = complaints.filter(
    (c) => c.isEscalated || c.complaintType === 'Non-Compliance' || c.complaintType === 'Execution',
  ).length

  const litigations = Array.isArray(dossier?.litigations) ? dossier.litigations : []
  const litigationsCount = Math.max(
    typeof row.litigations_count === 'number' && Number.isFinite(row.litigations_count) ? row.litigations_count : 0,
    litigations.length,
  )
  const hasInjunction = litigations.some((l) => l.injunctionPassed === true)

  const docCategories = new Set(
    (Array.isArray(dossier?.documents) ? dossier.documents : [])
      .map((d) => d.category)
      .filter(Boolean),
  )

  const changelog = Array.isArray(row.changelog)
    ? row.changelog
    : Array.isArray(dossier?.changelog)
      ? dossier.changelog
      : []
  const criticalChangelogCount = changelog.filter((e) => e.severity === 'critical').length

  const { encumbranceCount, costIncurredRatio, financialWorkDonePct } = extractFinancialMetrics(
    dossier?.financials,
  )

  const constructionPct =
    row.construction_pct != null && Number.isFinite(Number(row.construction_pct))
      ? Number(row.construction_pct)
      : dossier && Array.isArray(dossier.constructionProgress)
        ? averageConstructionPct(dossier as ReraProjectDossier)
        : null

  return {
    reraId: String(row.rera_id).toUpperCase(),
    status: row.status ?? dossier?.status ?? null,
    registrationDate: row.registration_date ?? dossier?.registrationDate ?? null,
    originalCompletionDate,
    revisedCompletionDate,
    extensionMonths: delta.isExtended ? delta.months : 0,
    totalUnits,
    soldUnits,
    salesPct,
    constructionPct,
    complaintsCount,
    escalatedComplaintsCount,
    litigationsCount,
    hasInjunction,
    encumbranceCount,
    costIncurredRatio,
    financialWorkDonePct,
    statutoryDocCategories: docCategories.size,
    criticalChangelogCount,
    fieldCompleteness: dossier?.fieldCompleteness ?? (dossier ? 'full' : 'partial'),
    lastSyncedAt: row.captured_at ?? dossier?.lastSyncedAt ?? null,
  }
}

/**
 * Aggregate multiple RERA phase summaries for a single project.
 * Uses conservative (risk-preserving) rules so a lapsed or litigated phase is never masked.
 */
export function aggregateReraSummaries(
  summaries: ReraDossierSummary[],
): ReraDossierSummary | null {
  if (summaries.length === 0) return null
  if (summaries.length === 1) return summaries[0]

  const worstStatusSummary = summaries.reduce((worst, cur) =>
    statusSeverity(cur.status) > statusSeverity(worst.status) ? cur : worst,
  )

  const unitKnown = summaries.filter((s) => s.totalUnits !== null && s.totalUnits > 0)
  const totalUnits = unitKnown.length
    ? unitKnown.reduce((acc, s) => acc + (s.totalUnits ?? 0), 0)
    : null
  const soldKnown = unitKnown.filter((s) => s.soldUnits !== null)
  const soldUnits =
    totalUnits !== null && soldKnown.length
      ? soldKnown.reduce((acc, s) => acc + (s.soldUnits ?? 0), 0)
      : null
  const salesPct =
    totalUnits !== null && soldUnits !== null && totalUnits > 0
      ? Math.round((soldUnits / totalUnits) * 1000) / 10
      : null

  const pctVals = summaries
    .map((s) => s.constructionPct)
    .filter((v): v is number => v !== null && Number.isFinite(v))
  const constructionPct = pctVals.length
    ? Math.round((pctVals.reduce((a, b) => a + b, 0) / pctVals.length) * 10) / 10
    : null

  const costVals = summaries
    .map((s) => s.costIncurredRatio)
    .filter((v): v is number => v !== null && Number.isFinite(v))
  const costIncurredRatio = costVals.length
    ? Math.round((costVals.reduce((a, b) => a + b, 0) / costVals.length) * 1000) / 1000
    : null

  const workVals = summaries
    .map((s) => s.financialWorkDonePct)
    .filter((v): v is number => v !== null && Number.isFinite(v))
  const financialWorkDonePct = workVals.length
    ? Math.round((workVals.reduce((a, b) => a + b, 0) / workVals.length) * 10) / 10
    : null

  const latestSync = summaries
    .map((s) => s.lastSyncedAt)
    .filter((d): d is string => Boolean(d))
    .sort()
    .pop() ?? null

  const latestRevised = summaries
    .map((s) => s.revisedCompletionDate)
    .filter((d): d is string => Boolean(d))
    .sort()
    .pop() ?? null

  const earliestOrig = summaries
    .map((s) => s.originalCompletionDate)
    .filter((d): d is string => Boolean(d))
    .sort()[0] ?? null

  const earliestReg = summaries
    .map((s) => s.registrationDate)
    .filter((d): d is string => Boolean(d))
    .sort()[0] ?? null

  return {
    reraId: summaries[0].reraId,
    status: worstStatusSummary.status,
    registrationDate: earliestReg,
    originalCompletionDate: earliestOrig,
    revisedCompletionDate: latestRevised,
    extensionMonths: Math.max(...summaries.map((s) => s.extensionMonths)),
    totalUnits,
    soldUnits,
    salesPct,
    constructionPct,
    complaintsCount: summaries.reduce((acc, s) => acc + s.complaintsCount, 0),
    escalatedComplaintsCount: summaries.reduce((acc, s) => acc + s.escalatedComplaintsCount, 0),
    litigationsCount: summaries.reduce((acc, s) => acc + s.litigationsCount, 0),
    hasInjunction: summaries.some((s) => s.hasInjunction),
    encumbranceCount: summaries.reduce((acc, s) => acc + s.encumbranceCount, 0),
    costIncurredRatio,
    financialWorkDonePct,
    statutoryDocCategories: Math.max(...summaries.map((s) => s.statutoryDocCategories)),
    criticalChangelogCount: summaries.reduce((acc, s) => acc + s.criticalChangelogCount, 0),
    fieldCompleteness: summaries.some((s) => s.fieldCompleteness === 'full') ? 'full' : 'partial',
    lastSyncedAt: latestSync,
  }
}
