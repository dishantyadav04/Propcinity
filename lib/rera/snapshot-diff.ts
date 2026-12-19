import type { ChangelogEvent, ReraProjectDossier } from '@/lib/rera/types'

/**
 * Compares two snapshots of the same project and emits typed, ranked changes.
 *
 * Ranking mirrors statutory impact:
 * status/abeyance > possession slip > promoter change > escalation > litigation
 * > new filings > construction movement. Higher priority floats to the top.
 */

export type ChangeKind =
  | 'status_changed'
  | 'possession_date_revised'
  | 'promoter_changed'
  | 'complaint_filed'
  | 'complaint_status_changed'
  | 'complaint_escalated'
  | 'litigation_added'
  | 'construction_progress'
  | 'documents_added'
  | 'units_reclassified'

export interface DetectedChange {
  kind: ChangeKind
  category: ChangelogEvent['category']
  severity: ChangelogEvent['severity']
  priority: number
  summary: string
  previousValue?: string
  newValue?: string
  details?: Array<{ label: string; value: string }>
}

const PRIORITY = {
  statusAbeyance: 130,
  statusChange: 125,
  possessionMajor: 125,
  possessionMinor: 115,
  promoter: 115,
  escalation: 105,
  litigation: 100,
  filing: 90,
  progress: 80,
} as const

const DAY_MS = 86_400_000

function parseDate(value: string | null | undefined): number | null {
  if (!value) return null
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? ms : null
}

function shiftDays(from: string, to: string): number | null {
  const a = parseDate(from)
  const b = parseDate(to)
  if (a === null || b === null) return null
  return Math.round((b - a) / DAY_MS)
}

function label(value: string): string {
  return value && value !== '—' ? value : 'not reported'
}

const PROGRESS_STEP = 1

export function diffDossiers(
  previous: ReraProjectDossier,
  next: ReraProjectDossier,
): DetectedChange[] {
  const changes: DetectedChange[] = []

  // Status
  if (previous.status !== next.status) {
    const severe =
      next.status === 'Under Abeyance' ||
      next.status === 'Revoked' ||
      next.status === 'De-Registered'
    changes.push({
      kind: 'status_changed',
      category: 'STATUS',
      severity: severe ? 'critical' : 'warning',
      priority: severe ? PRIORITY.statusAbeyance : PRIORITY.statusChange,
      summary: `Project status changed from ${previous.status} to ${next.status}`,
      previousValue: previous.status,
      newValue: next.status,
    })
  }

  // Possession / completion date
  if (
    previous.revisedCompletionDate &&
    next.revisedCompletionDate &&
    previous.revisedCompletionDate !== next.revisedCompletionDate
  ) {
    const slip = shiftDays(previous.revisedCompletionDate, next.revisedCompletionDate)
    const major = slip !== null && slip > 180
    changes.push({
      kind: 'possession_date_revised',
      category: 'TIMELINE',
      severity: major ? 'critical' : 'warning',
      priority: major ? PRIORITY.possessionMajor : PRIORITY.possessionMinor,
      summary:
        slip === null
          ? 'Declared completion date revised'
          : `Declared completion date moved ${slip > 0 ? 'out' : 'in'} by ${Math.abs(slip)} days`,
      previousValue: previous.revisedCompletionDate,
      newValue: next.revisedCompletionDate,
    })
  }

  // Promoter
  if (
    previous.promoterRawName &&
    next.promoterRawName &&
    previous.promoterRawName.trim().toLowerCase() !== next.promoterRawName.trim().toLowerCase()
  ) {
    changes.push({
      kind: 'promoter_changed',
      category: 'STATUS',
      severity: 'warning',
      priority: PRIORITY.promoter,
      summary: 'Promoter entity changed',
      previousValue: previous.promoterRawName,
      newValue: next.promoterRawName,
    })
  }

  // Complaints
  const prevComplaints = new Map(previous.complaints.map((c) => [c.complaintNo || c.id, c]))
  const nextComplaints = new Map(next.complaints.map((c) => [c.complaintNo || c.id, c]))

  for (const [id, complaint] of nextComplaints) {
    const before = prevComplaints.get(id)
    if (!before) {
      changes.push({
        kind: 'complaint_filed',
        category: 'LEGAL',
        severity: 'warning',
        priority: PRIORITY.filing,
        summary: `New ${complaint.complaintType.toLowerCase()} complaint ${id} filed`,
        newValue: complaint.status,
        details: [
          { label: 'Complaint', value: id },
          { label: 'Filed', value: label(complaint.filingDate) },
        ],
      })
      continue
    }

    if (before.status !== complaint.status) {
      changes.push({
        kind: 'complaint_status_changed',
        category: 'LEGAL',
        severity: 'info',
        priority: PRIORITY.filing,
        summary: `Complaint ${id} status changed`,
        previousValue: before.status,
        newValue: complaint.status,
      })
    }

    if (!before.isEscalated && complaint.isEscalated) {
      changes.push({
        kind: 'complaint_escalated',
        category: 'LEGAL',
        severity: 'critical',
        priority: PRIORITY.escalation,
        summary: `Complaint ${id} escalated`,
        previousValue: 'Not escalated',
        newValue: 'Escalated',
      })
    }
  }

  // Litigation
  const prevCases = new Set(previous.litigations.map((l) => l.id || `${l.caseNumber}/${l.year}`))
  for (const litigation of next.litigations) {
    const key = litigation.id || `${litigation.caseNumber}/${litigation.year}`
    if (prevCases.has(key)) continue
    changes.push({
      kind: 'litigation_added',
      category: 'LEGAL',
      severity: 'critical',
      priority: PRIORITY.litigation,
      summary: `Litigation added: ${litigation.caseType} ${litigation.caseNumber}/${litigation.year}`,
      newValue: litigation.courtName,
      details: [
        { label: 'Case', value: `${litigation.caseNumber}/${litigation.year}` },
        { label: 'Court', value: label(litigation.courtName) },
      ],
    })
  }

  // Documents
  const prevDocs = new Set(previous.documents.map((d) => d.id || d.fileName))
  const addedDocs = next.documents.filter((d) => !prevDocs.has(d.id || d.fileName))
  if (addedDocs.length > 0) {
    changes.push({
      kind: 'documents_added',
      category: 'DOCUMENTS',
      severity: 'info',
      priority: PRIORITY.filing,
      summary: `${addedDocs.length} new statutory document${addedDocs.length === 1 ? '' : 's'} uploaded`,
      details: addedDocs.slice(0, 5).map((d) => ({ label: d.category, value: d.documentName })),
    })
  }

  // Construction progress
  const prevBuildings = new Map(
    previous.constructionProgress.map((b) => [`${b.buildingName}|${b.wingName}`, b]),
  )
  for (const building of next.constructionProgress) {
    const before = prevBuildings.get(`${building.buildingName}|${building.wingName}`)
    if (!before) continue
    const delta = building.overallMilestonePct - before.overallMilestonePct
    if (delta >= PROGRESS_STEP) {
      changes.push({
        kind: 'construction_progress',
        category: 'CONSTRUCTION',
        severity: 'info',
        priority: PRIORITY.progress,
        summary: `${building.buildingName}${building.wingName !== 'NA' ? ` ${building.wingName}` : ''} progress advanced to ${building.overallMilestonePct}%`,
        previousValue: `${before.overallMilestonePct}%`,
        newValue: `${building.overallMilestonePct}%`,
      })
    }
  }

  // Unit reclassification
  const prevSales = new Map(previous.sales.map((s) => [s.buildingName, s]))
  for (const sale of next.sales) {
    const before = prevSales.get(sale.buildingName)
    if (!before) continue
    if (before.total !== sale.total || before.sold !== sale.sold) {
      changes.push({
        kind: 'units_reclassified',
        category: 'INVENTORY',
        severity: 'info',
        priority: PRIORITY.progress,
        summary: `${sale.buildingName} inventory changed to ${sale.sold}/${sale.total} sold`,
        previousValue: `${before.sold}/${before.total}`,
        newValue: `${sale.sold}/${sale.total}`,
      })
    }
  }

  return changes.sort((a, b) => b.priority - a.priority)
}

export function changesToEvents(
  changes: DetectedChange[],
  reraId: string,
  detectedAt: string,
): ChangelogEvent[] {
  const date = detectedAt.slice(0, 10)
  return changes.map((change, index) => ({
    id: `${reraId}-${change.kind}-${detectedAt}-${index}`,
    date,
    detectedAt,
    category: change.category,
    severity: change.severity,
    summary: change.summary,
    previousValue: change.previousValue,
    newValue: change.newValue,
    details: change.details,
  }))
}

export function mergeChangelogEvents(
  incoming: ChangelogEvent[],
  existing: ChangelogEvent[],
  maxEvents = 200,
): ChangelogEvent[] {
  const seen = new Set<string>()
  const merged: ChangelogEvent[] = []
  for (const evt of [...incoming, ...existing]) {
    if (!evt?.id || seen.has(evt.id)) continue
    seen.add(evt.id)
    merged.push(evt)
  }
  merged.sort((a, b) => Date.parse(b.detectedAt || b.date) - Date.parse(a.detectedAt || a.date))
  return merged.slice(0, maxEvents)
}
