'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Gavel,
  HardHat,
  History,
  Landmark,
  QrCode,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import type { Project } from '@/types/project'
import type { ReraTabId } from '@/lib/project-tabs'
import type { ReraProjectDossier } from '@/lib/rera/types'
import {
  computePossessionDelta,
  formatInrCrores,
  formatReraDate,
  formatReraNumber,
  formatRelativeSync,
} from '@/lib/rera/format'
import { normalizeReraId } from '@/lib/rera/capture-format'
import { deriveRiskFlags } from '@/lib/finance-engine'
import RiskFlags from '@/components/property/RiskFlags'

interface ReraRegistrationEntry {
  id: string
  reraId: string
  normalizedId: string | null
  reraLink?: string
  description?: string
}

interface ReraTabDef {
  id: ReraTabId
  label: string
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
  badge?: number
}

function statusPillClass(status: string): string {
  const s = status.toLowerCase()
  if (s.includes('active') || s.includes('completed') || s.includes('registered')) {
    return 'border-emerald-200 bg-emerald-50 text-emerald-800'
  }
  if (s.includes('lapsed') || s.includes('revoked') || s.includes('abeyance')) {
    return 'border-rose-200 bg-rose-50 text-rose-800'
  }
  return 'border-amber-200 bg-amber-50 text-amber-800'
}

function severityPillClass(severity: 'info' | 'warning' | 'critical'): string {
  if (severity === 'critical') return 'border-rose-200 bg-rose-50 text-rose-800'
  if (severity === 'warning') return 'border-amber-200 bg-amber-50 text-amber-800'
  return 'border-sky-200 bg-sky-50 text-sky-800'
}

function EmptyNote({ message }: { message: string }) {
  return (
    <div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] bg-[var(--surface-raised)]/60 p-6 text-center text-xs text-[var(--text-muted)]">
      {message}
    </div>
  )
}

export default function ReraSection({
  project,
  onOpenFinance,
}: {
  project: Project
  onOpenFinance?: () => void
}) {
  const registrations = useMemo<ReraRegistrationEntry[]>(() => {
    if (project.reraRegistrations?.length) {
      return project.reraRegistrations.map((reg) => ({
        id: reg.id,
        reraId: reg.reraId,
        normalizedId: normalizeReraId(reg.reraId),
        reraLink: reg.reraLink,
        description: reg.description,
      }))
    }
    if (project.reraId) {
      return [
        {
          id: 'primary',
          reraId: project.reraId,
          normalizedId: normalizeReraId(project.reraId),
          reraLink: project.reraLink,
          description: undefined,
        },
      ]
    }
    return []
  }, [project.reraId, project.reraLink, project.reraRegistrations])

  const queryIds = useMemo(
    () =>
      Array.from(
        new Set(
          registrations
            .map((r) => r.normalizedId)
            .filter((id): id is string => id !== null),
        ),
      ),
    [registrations],
  )

  const [selectedRegIndex, setSelectedRegIndex] = useState(0)
  const [dossiersById, setDossiersById] = useState<Record<string, ReraProjectDossier>>({})
  const [loading, setLoading] = useState(() => queryIds.length > 0)
  const [activeTab, setActiveTab] = useState<ReraTabId>('overview')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [expandedBuildings, setExpandedBuildings] = useState<Record<number, boolean>>({ 0: true })
  const [docCategory, setDocCategory] = useState<string>('All')
  const tabsRef = useRef<HTMLDivElement>(null)

  const queryKey = queryIds.join(',')

  useEffect(() => {
    if (!queryKey) return
    let alive = true
    fetch(`/api/rera-dossiers?ids=${encodeURIComponent(queryKey)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed to load RERA dossiers'))))
      .then((payload: { dossiers?: Record<string, ReraProjectDossier> }) => {
        if (!alive) return
        setDossiersById(payload.dossiers ?? {})
      })
      .catch(() => {
        if (!alive) return
        setDossiersById({})
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [queryKey])

  const activeReg = registrations[selectedRegIndex] ?? registrations[0]
  const dossier = activeReg?.normalizedId ? dossiersById[activeReg.normalizedId] ?? null : null
  const reraRisk = useMemo(() => deriveRiskFlags(project), [project])

  const tabs = useMemo<ReraTabDef[]>(() => {
    if (!dossier) return [{ id: 'overview', label: 'Overview & QR', icon: QrCode }]
    return [
      { id: 'overview', label: 'Overview & QR', icon: QrCode },
      { id: 'construction', label: 'Construction', icon: HardHat, badge: dossier.constructionProgress.length || undefined },
      { id: 'buildings', label: 'Buildings & Units', icon: Building2, badge: dossier.buildings.length || undefined },
      { id: 'sales', label: 'Sales & Inventory', icon: BarChart3 },
      { id: 'financials', label: 'Financials & Bank', icon: Landmark },
      { id: 'legal', label: 'Legal & Docs', icon: FileText, badge: dossier.litigations.length + dossier.documents.length || undefined },
      { id: 'professionals', label: 'Professionals', icon: Users, badge: dossier.professionals.length || undefined },
      { id: 'complaints', label: 'Complaints', icon: Gavel, badge: dossier.complaints.length || undefined },
      { id: 'changelog', label: 'Weekly Changelog', icon: History, badge: dossier.changelog.length || undefined },
    ]
  }, [dossier])

  const resolvedTab: ReraTabId = tabs.some((t) => t.id === activeTab) ? activeTab : 'overview'
  const activeTabIndex = Math.max(0, tabs.findIndex((t) => t.id === resolvedTab))
  const prevTab = activeTabIndex > 0 ? tabs[activeTabIndex - 1] : null
  const nextTab = activeTabIndex < tabs.length - 1 ? tabs[activeTabIndex + 1] : null

  const selectTab = (id: ReraTabId) => {
    setActiveTab(id)
    const el = tabsRef.current?.querySelector(`[data-rera-tab="${id}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
  }

  const copyReraId = (id: string) => {
    navigator.clipboard?.writeText(id)
    setCopiedId(id)
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000)
  }

  if (registrations.length === 0) {
    return (
      <div className="space-y-4">
        <EmptyNote message="RERA registration details have not been added for this project yet." />
        <div className="space-y-2 border-t border-[var(--border)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]">
              What this means for your loan
            </h3>
            {onOpenFinance && (
              <button
                type="button"
                onClick={onOpenFinance}
                className="text-xs font-bold text-[var(--primary)] hover:underline"
              >
                Open Finance plan
              </button>
            )}
          </div>
          <RiskFlags flags={reraRisk.flags} level={reraRisk.level} />
        </div>
      </div>
    )
  }

  const delta = dossier
    ? computePossessionDelta(dossier.originalCompletionDate, dossier.revisedCompletionDate)
    : null
  const soldPct =
    dossier && dossier.totalUnits > 0
      ? Math.round((dossier.soldUnits / dossier.totalUnits) * 100)
      : null

  return (
    <div className="space-y-5">
      {/* Registration / Phase Switcher (when multiple RERA IDs exist) */}
      {registrations.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-black uppercase tracking-wider text-[var(--text-muted)]">
            Phase / RERA ID:
          </span>
          {registrations.map((reg, idx) => {
            const hasData = Boolean(reg.normalizedId && dossiersById[reg.normalizedId])
            const active = idx === selectedRegIndex
            return (
              <button
                key={reg.id}
                type="button"
                onClick={() => {
                  setSelectedRegIndex(idx)
                  setActiveTab('overview')
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                    : 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:border-[var(--primary)]'
                }`}
              >
                <span className="font-mono">{reg.reraId}</span>
                {reg.description && (
                  <span className={active ? 'text-white/80' : 'text-[var(--text-muted)]'}>
                    · {reg.description}
                  </span>
                )}
                {hasData && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-white' : 'bg-emerald-500'}`}
                    title="Weekly MahaRERA dossier synced"
                  />
                )}
              </button>
            )
          })}
        </div>
      )}

      {/* Active Registration Banner & Sync Metadata */}
      {activeReg && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/60 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-black uppercase tracking-wider text-[var(--text-muted)]">
              RERA No.
            </span>
            <span className="font-mono text-sm font-black text-[var(--text-primary)]">
              {activeReg.reraId}
            </span>
            <button
              type="button"
              onClick={() => copyReraId(activeReg.reraId)}
              aria-label={`Copy RERA ID ${activeReg.reraId}`}
              className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-white px-2 py-0.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--primary)]"
            >
              {copiedId === activeReg.reraId ? (
                <>
                  <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
            {dossier && (
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusPillClass(dossier.status)}`}
              >
                {dossier.status}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
            {loading ? (
              <span>Checking weekly MahaRERA dossier...</span>
            ) : dossier ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                <Clock className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
                Synced weekly · Last updated {formatRelativeSync(dossier.lastSyncedAt)}
              </span>
            ) : (
              <span>Basic RERA record · Weekly MahaRERA dossier pending sync</span>
            )}
            {(dossier?.officialMahaReraUrl || activeReg.reraLink) && (
              <a
                href={dossier?.officialMahaReraUrl || activeReg.reraLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold text-[var(--primary)] hover:underline"
              >
                Official Portal <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      )}

      {/* KPI Strip when full weekly dossier is available */}
      {dossier && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-white p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Timeline Status
            </p>
            <p
              className={`mt-1 text-sm font-black ${
                delta?.isExtended ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {delta?.label ?? 'Not reported'}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Orig: {formatReraDate(dossier.originalCompletionDate)}
            </p>
          </div>

          <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-white p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Revised Completion
            </p>
            <p className="mt-1 text-sm font-black text-[var(--text-primary)]">
              {formatReraDate(dossier.revisedCompletionDate)}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Reg: {formatReraDate(dossier.registrationDate)}
            </p>
          </div>

          <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-white p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Total Inventory
            </p>
            <p className="mt-1 text-sm font-black text-[var(--text-primary)]">
              {dossier.totalUnits > 0 ? `${formatReraNumber(dossier.totalUnits)} Units` : 'Not reported'}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              {dossier.totalBuildings > 0
                ? `${dossier.totalBuildings} building${dossier.totalBuildings === 1 ? '' : 's'}`
                : 'Building count N/A'}
            </p>
          </div>

          <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-white p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Units Sold
            </p>
            <p className="mt-1 text-sm font-black text-[var(--text-primary)]">
              {soldPct !== null ? `${soldPct}% (${formatReraNumber(dossier.soldUnits)})` : 'Not reported'}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              {dossier.totalUnits > 0
                ? `${formatReraNumber(Math.max(0, dossier.totalUnits - dossier.soldUnits))} unsold`
                : 'Sales ledger N/A'}
            </p>
          </div>

          <div className="col-span-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-white p-3.5 sm:col-span-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Legal &amp; Complaints
            </p>
            <p
              className={`mt-1 text-sm font-black ${
                dossier.complaints.length > 0 || dossier.litigations.length > 0
                  ? 'text-amber-700'
                  : 'text-emerald-700'
              }`}
            >
              {dossier.complaints.length} Complaint{dossier.complaints.length === 1 ? '' : 's'} ·{' '}
              {dossier.litigations.length} Case{dossier.litigations.length === 1 ? '' : 's'}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              {dossier.documents.length} statutory docs
            </p>
          </div>
        </div>
      )}

      {/* Horizontal Sub-Tabs (shown when dossier is loaded) */}
      {dossier && (
        <div
          ref={tabsRef}
          role="tablist"
          aria-label="RERA dossier sections"
          className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon
            const active = resolvedTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                data-rera-tab={tab.id}
                aria-selected={active}
                onClick={() => selectTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold transition-all ${
                  active
                    ? 'border-[var(--primary)] bg-[var(--primary)] text-white shadow-xs'
                    : 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:border-[var(--primary)] hover:text-[var(--primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                <span>{tab.label}</span>
                {tab.badge != null && tab.badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-black leading-none ${
                      active ? 'bg-white/20 text-white' : 'bg-white text-[var(--text-primary)]'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      {/* Active Tab Content */}
      <div className="space-y-5">
        {resolvedTab === 'overview' && (
          <div className="space-y-6">
            {/* QR Cards */}
            <div>
              <h3 className="mb-3 text-xs font-black uppercase tracking-wider text-[var(--text-muted)]">
                RERA Registration &amp; Verification QR
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {registrations.map((reg) => {
                  const link =
                    reg.reraLink ||
                    (reg.normalizedId ? dossiersById[reg.normalizedId]?.officialMahaReraUrl : undefined)
                  return (
                    <div
                      key={reg.id}
                      className="flex items-center gap-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/60 p-4"
                    >
                      {link ? (
                        <a
                          href={link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group shrink-0"
                          title={`Open RERA portal for ${reg.reraId}`}
                        >
                          <div className="flex h-24 w-24 items-center justify-center rounded-lg border border-[var(--border)] bg-white p-1 transition-shadow group-hover:shadow-md">
                            <QRCodeSVG
                              value={link}
                              size={88}
                              level="M"
                              marginSize={1}
                              title={`RERA QR code for ${reg.reraId}`}
                              aria-label={`QR code linking to RERA registration ${reg.reraId}`}
                            />
                          </div>
                        </a>
                      ) : (
                        <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-white p-2 text-center text-[11px] text-[var(--text-muted)]">
                          No RERA link
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-black uppercase tracking-wider text-[var(--text-muted)]">
                          RERA No.
                        </p>
                        <p className="mt-0.5 break-all font-mono text-sm font-bold text-[var(--text-primary)]">
                          {reg.reraId}
                        </p>
                        {reg.description && (
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">{reg.description}</p>
                        )}
                        {link && (
                          <a
                            href={link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1.5 inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)] hover:underline"
                          >
                            Verify on portal <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Detailed Promoter, Land & Address cards when dossier exists */}
            {dossier ? (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-white p-4">
                  <h3 className="text-xs font-black uppercase tracking-wider text-[var(--text-muted)]">
                    Promoter &amp; Filing Identity
                  </h3>
                  <dl className="mt-3 space-y-2 text-xs">
                    <div className="flex justify-between gap-4">
                      <dt className="text-[var(--text-muted)]">Promoter Entity</dt>
                      <dd className="text-right font-bold text-[var(--text-primary)]">
                        {dossier.promoterRawName || dossier.builderBrand || 'Not reported'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[var(--text-muted)]">Organization Type</dt>
                      <dd className="text-right font-semibold text-[var(--text-secondary)]">
                        {dossier.promoterOrgType || 'Not reported'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-[var(--text-muted)]">Project Type</dt>
                      <dd className="text-right font-semibold text-[var(--text-secondary)]">
                        {dossier.projectType || 'Not reported'}
                      </dd>
                    </div>
                    {dossier.acknowledgementNo && (
                      <div className="flex justify-between gap-4">
                        <dt className="text-[var(--text-muted)]">Acknowledgement No.</dt>
                        <dd className="text-right font-mono font-semibold text-[var(--text-secondary)]">
                          {dossier.acknowledgementNo}
                        </dd>
                      </div>
                    )}
                    {dossier.address.addressLine && (
                      <div className="border-t border-[var(--border)] pt-2">
                        <dt className="text-[var(--text-muted)]">Site Address</dt>
                        <dd className="mt-0.5 text-[var(--text-secondary)]">
                          {[
                            dossier.address.addressLine,
                            dossier.address.locality,
                            dossier.address.taluka,
                            dossier.address.district,
                            dossier.address.pincode,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>

                <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-white p-4">
                  <h3 className="text-xs font-black uppercase tracking-wider text-[var(--text-muted)]">
                    Land Area, FSI &amp; Boundaries
                  </h3>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <div>
                      <dt className="text-[var(--text-muted)]">Plot / Survey No.</dt>
                      <dd className="font-bold text-[var(--text-primary)]">
                        {dossier.land.plotNumber || 'Not reported'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Total Land Area</dt>
                      <dd className="font-bold text-[var(--text-primary)]">
                        {dossier.land.landAreaSqm > 0
                          ? `${formatReraNumber(dossier.land.landAreaSqm)} sq.m`
                          : 'Not reported'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Permissible FSI</dt>
                      <dd className="font-bold text-[var(--text-primary)]">
                        {dossier.land.totalPermissibleFsiSqm > 0
                          ? `${formatReraNumber(dossier.land.totalPermissibleFsiSqm)} sq.m`
                          : 'Not reported'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Proposed Built-up</dt>
                      <dd className="font-bold text-[var(--text-primary)]">
                        {dossier.land.proposedBuiltUpAreaSqm > 0
                          ? `${formatReraNumber(dossier.land.proposedBuiltUpAreaSqm)} sq.m`
                          : 'Not reported'}
                      </dd>
                    </div>
                    {(dossier.boundaries.north ||
                      dossier.boundaries.south ||
                      dossier.boundaries.east ||
                      dossier.boundaries.west) && (
                      <div className="col-span-2 mt-1 border-t border-[var(--border)] pt-2">
                        <dt className="mb-1 text-[var(--text-muted)]">Declared Plot Boundaries</dt>
                        <dd className="grid grid-cols-2 gap-1.5 text-[11px] text-[var(--text-secondary)]">
                          <span>N: {dossier.boundaries.north || '—'}</span>
                          <span>S: {dossier.boundaries.south || '—'}</span>
                          <span>E: {dossier.boundaries.east || '—'}</span>
                          <span>W: {dossier.boundaries.west || '—'}</span>
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              </div>
            ) : (
              !loading && (
                <div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] bg-[var(--surface-raised)]/50 p-4 text-xs text-[var(--text-secondary)]">
                  <p className="font-bold text-[var(--text-primary)]">
                    Detailed MahaRERA Dossier Pending Weekly Sync
                  </p>
                  <p className="mt-1 text-[var(--text-muted)]">
                    Building-level construction milestones, unit sales ledger, designated 70% RERA escrow bank, statutory documents, complaints, and weekly changelog will appear here automatically after the next weekly admin MahaRERA sync for{' '}
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      {activeReg?.reraId}
                    </span>
                    .
                  </p>
                </div>
              )
            )}

            {/* Loan Risk Bridge (preserved from previous RERA tab) */}
            <div className="space-y-3 border-t border-[var(--border)] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]">
                  What this means for your home loan
                </h3>
                {onOpenFinance && (
                  <button
                    type="button"
                    onClick={onOpenFinance}
                    className="text-xs font-bold text-[var(--primary)] hover:underline"
                  >
                    Open Finance section
                  </button>
                )}
              </div>
              <RiskFlags flags={reraRisk.flags} level={reraRisk.level} />
            </div>
          </div>
        )}

        {/* Construction Tab */}
        {dossier && resolvedTab === 'construction' && (
          <div className="space-y-3">
            {dossier.constructionProgress.length === 0 ? (
              <EmptyNote message="Building-level Form 1 construction activities were not disclosed in the latest MahaRERA snapshot." />
            ) : (
              dossier.constructionProgress.map((b, idx) => {
                const open = Boolean(expandedBuildings[idx])
                return (
                  <div
                    key={`${b.buildingName}-${b.wingName}-${idx}`}
                    className="overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)] bg-white"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedBuildings((prev) => ({ ...prev, [idx]: !prev[idx] }))
                      }
                      className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-[var(--surface-raised)]/50"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-black text-[var(--text-primary)]">
                          {b.buildingName}
                          {b.wingName && b.wingName !== 'NA' ? ` · Wing ${b.wingName}` : ''}
                        </p>
                        {b.architectName && (
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            Architect: {b.architectName}
                            {b.architectCoaNo ? ` (${b.architectCoaNo})` : ''}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <div className="w-24 sm:w-32">
                          <div className="flex justify-between text-[11px] font-bold">
                            <span className="text-[var(--text-muted)]">Progress</span>
                            <span className="text-[var(--primary)]">{b.overallMilestonePct}%</span>
                          </div>
                          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-raised)]">
                            <div
                              className="h-full rounded-full bg-[var(--primary)]"
                              style={{ width: `${Math.min(100, Math.max(0, b.overallMilestonePct))}%` }}
                            />
                          </div>
                        </div>
                        {open ? (
                          <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                        )}
                      </div>
                    </button>

                    {open && (
                      <div className="border-t border-[var(--border)] bg-[var(--surface-raised)]/40 p-4">
                        {b.activities.length === 0 ? (
                          <p className="text-xs text-[var(--text-muted)]">
                            No granular activity checklist reported for this building.
                          </p>
                        ) : (
                          <div className="grid gap-2 sm:grid-cols-2">
                            {b.activities.map((act, aIdx) => (
                              <div
                                key={`${act.activityName}-${aIdx}`}
                                className="rounded-lg border border-[var(--border)] bg-white p-2.5 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-[var(--text-primary)]">
                                    {act.activityName}
                                  </span>
                                  <span className="shrink-0 font-black text-[var(--primary)]">
                                    {act.percentComplete}%
                                  </span>
                                </div>
                                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-raised)]">
                                  <div
                                    className="h-full rounded-full bg-emerald-500"
                                    style={{ width: `${Math.min(100, Math.max(0, act.percentComplete))}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        )}

        {/* Buildings & Units Tab */}
        {dossier && resolvedTab === 'buildings' && (
          <div className="space-y-5">
            {dossier.buildings.length === 0 && dossier.parking.length === 0 ? (
              <EmptyNote message="Building configuration and parking schedules were not reported in this snapshot." />
            ) : (
              <>
                {dossier.buildings.length > 0 && (
                  <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)]">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[11px] font-black uppercase tracking-wider text-[var(--text-muted)]">
                          <th className="px-3.5 py-2.5">Building / Wing</th>
                          <th className="px-3.5 py-2.5 text-right">Sanctioned Floors</th>
                          <th className="px-3.5 py-2.5 text-right">Proposed Floors</th>
                          <th className="px-3.5 py-2.5 text-right">Residential</th>
                          <th className="px-3.5 py-2.5 text-right">Non-Res</th>
                          <th className="px-3.5 py-2.5 text-right">Total Units</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {dossier.buildings.map((row, idx) => (
                          <tr key={`${row.buildingName}-${row.wingName}-${idx}`}>
                            <td className="px-3.5 py-2.5 font-bold text-[var(--text-primary)]">
                              {row.buildingName}
                              {row.wingName && row.wingName !== 'NA' ? ` (${row.wingName})` : ''}
                            </td>
                            <td className="px-3.5 py-2.5 text-right">{row.floorsSanctioned}</td>
                            <td className="px-3.5 py-2.5 text-right">{row.floorsProposed}</td>
                            <td className="px-3.5 py-2.5 text-right">{formatReraNumber(row.residentialUnits)}</td>
                            <td className="px-3.5 py-2.5 text-right">{formatReraNumber(row.nonResidentialUnits)}</td>
                            <td className="px-3.5 py-2.5 text-right font-black text-[var(--text-primary)]">
                              {formatReraNumber(row.totalUnits)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {dossier.parking.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs font-black uppercase tracking-wider text-[var(--text-muted)]">
                      Declared Parking Allocation
                    </h3>
                    <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)]">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[11px] font-black uppercase tracking-wider text-[var(--text-muted)]">
                            <th className="px-3.5 py-2.5">Building</th>
                            <th className="px-3.5 py-2.5">Parking Type</th>
                            <th className="px-3.5 py-2.5 text-right">2-Wheeler</th>
                            <th className="px-3.5 py-2.5 text-right">4-Wheeler</th>
                            <th className="px-3.5 py-2.5 text-right">Visitor</th>
                            <th className="px-3.5 py-2.5 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border)]">
                          {dossier.parking.map((p, idx) => (
                            <tr key={`${p.buildingName}-${p.parkingType}-${idx}`}>
                              <td className="px-3.5 py-2.5 font-bold text-[var(--text-primary)]">
                                {p.buildingName}
                              </td>
                              <td className="px-3.5 py-2.5">{p.parkingType}</td>
                              <td className="px-3.5 py-2.5 text-right">{formatReraNumber(p.twoWheelerTotal)}</td>
                              <td className="px-3.5 py-2.5 text-right">{formatReraNumber(p.fourWheelerTotal)}</td>
                              <td className="px-3.5 py-2.5 text-right">{formatReraNumber(p.visitorParking)}</td>
                              <td className="px-3.5 py-2.5 text-right font-black text-[var(--text-primary)]">
                                {formatReraNumber(p.totalParking)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Sales Tab */}
        {dossier && resolvedTab === 'sales' && (
          <div>
            {dossier.sales.length === 0 ? (
              <EmptyNote message="Building-wise unit sales breakdown was not disclosed in the latest snapshot." />
            ) : (
              <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[11px] font-black uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="px-3.5 py-2.5">Building</th>
                      <th className="px-3.5 py-2.5 text-right">Total</th>
                      <th className="px-3.5 py-2.5 text-right">Sold</th>
                      <th className="px-3.5 py-2.5 text-right">Unsold</th>
                      <th className="px-3.5 py-2.5 text-right">Booked</th>
                      <th className="px-3.5 py-2.5 text-right">Mortgaged</th>
                      <th className="px-3.5 py-2.5 text-right">Sold %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {dossier.sales.map((s, idx) => {
                      const pct = s.total > 0 ? Math.round((s.sold / s.total) * 100) : 0
                      return (
                        <tr key={`${s.buildingName}-${idx}`}>
                          <td className="px-3.5 py-2.5 font-bold text-[var(--text-primary)]">
                            {s.buildingName}
                          </td>
                          <td className="px-3.5 py-2.5 text-right">{formatReraNumber(s.total)}</td>
                          <td className="px-3.5 py-2.5 text-right font-bold text-emerald-700">
                            {formatReraNumber(s.sold)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right">{formatReraNumber(s.unsold)}</td>
                          <td className="px-3.5 py-2.5 text-right">{formatReraNumber(s.booked)}</td>
                          <td className="px-3.5 py-2.5 text-right">{formatReraNumber(s.mortgaged)}</td>
                          <td className="px-3.5 py-2.5 text-right font-black text-[var(--primary)]">
                            {pct}%
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Financials Tab */}
        {dossier && resolvedTab === 'financials' && (
          <div className="space-y-5">
            {dossier.financials.buildingCosts.length > 0 ? (
              <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[11px] font-black uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="px-3.5 py-2.5">Building / Cost Head</th>
                      <th className="px-3.5 py-2.5 text-right">Estimated</th>
                      <th className="px-3.5 py-2.5 text-right">Incurred</th>
                      <th className="px-3.5 py-2.5 text-right">Balance</th>
                      <th className="px-3.5 py-2.5 text-right">Work Done</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {dossier.financials.buildingCosts.map((c, idx) => (
                      <tr key={`${c.buildingName}-${idx}`}>
                        <td className="px-3.5 py-2.5 font-bold text-[var(--text-primary)]">
                          {c.buildingName}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">{formatInrCrores(c.estimatedCostInr)}</td>
                        <td className="px-3.5 py-2.5 text-right text-emerald-700 font-semibold">
                          {formatInrCrores(c.costIncurredInr)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">{formatInrCrores(c.balanceCostInr)}</td>
                        <td className="px-3.5 py-2.5 text-right font-black text-[var(--primary)]">
                          {c.workDonePct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyNote message="Form 2 / Form 3 building cost statements were not disclosed in this snapshot." />
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/50 p-4">
                <h3 className="text-xs font-black uppercase tracking-wider text-[var(--text-muted)]">
                  Designated 70% RERA Escrow Bank
                </h3>
                {dossier.financials.designatedBank.bankName ? (
                  <div className="mt-2 space-y-1 text-xs">
                    <p className="font-bold text-[var(--text-primary)]">
                      {dossier.financials.designatedBank.bankName}
                    </p>
                    {dossier.financials.designatedBank.branchName && (
                      <p className="text-[var(--text-secondary)]">
                        Branch: {dossier.financials.designatedBank.branchName}
                      </p>
                    )}
                    {dossier.financials.designatedBank.bankAddress && (
                      <p className="text-[var(--text-muted)]">
                        {dossier.financials.designatedBank.bankAddress}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    Designated bank details not reported in this snapshot.
                  </p>
                )}
              </div>

              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/50 p-4">
                <h3 className="text-xs font-black uppercase tracking-wider text-[var(--text-muted)]">
                  Declared Encumbrances / Charges
                </h3>
                {dossier.financials.encumbrances.length > 0 ? (
                  <ul className="mt-2 space-y-2 text-xs">
                    {dossier.financials.encumbrances.map((enc, idx) => (
                      <li key={`${enc.lenderName}-${idx}`} className="rounded border border-[var(--border)] bg-white p-2.5">
                        <p className="font-bold text-[var(--text-primary)]">{enc.lenderName}</p>
                        {enc.assetDetails && (
                          <p className="mt-0.5 text-[var(--text-secondary)]">{enc.assetDetails}</p>
                        )}
                        <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                          CERSAI: {enc.cersaiDeclared ? 'Declared' : 'Not declared'}
                          {enc.uploadDate ? ` · ${formatReraDate(enc.uploadDate)}` : ''}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-emerald-700 font-medium">
                    No active lender encumbrances reported in this snapshot.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Legal & Docs Tab */}
        {dossier && resolvedTab === 'legal' && (
          <div className="space-y-5">
            {/* Litigations */}
            <div>
              <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[var(--text-muted)]">
                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                Disclosed Litigations ({dossier.litigations.length})
              </h3>
              {dossier.litigations.length === 0 ? (
                <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs font-semibold text-emerald-800">
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  No pending court litigations disclosed in the latest MahaRERA filing.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[11px] font-black uppercase tracking-wider text-[var(--text-muted)]">
                        <th className="px-3.5 py-2.5">Case</th>
                        <th className="px-3.5 py-2.5">Court / Bench</th>
                        <th className="px-3.5 py-2.5">Type</th>
                        <th className="px-3.5 py-2.5">Injunction</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {dossier.litigations.map((lit) => (
                        <tr key={lit.id}>
                          <td className="px-3.5 py-2.5 font-mono font-bold text-[var(--text-primary)]">
                            {lit.caseNumber}/{lit.year}
                          </td>
                          <td className="px-3.5 py-2.5">
                            {lit.courtName}
                            {lit.city ? ` (${lit.city})` : ''}
                          </td>
                          <td className="px-3.5 py-2.5">{lit.caseType}</td>
                          <td className="px-3.5 py-2.5">
                            {lit.injunctionPassed ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" /> Yes
                              </span>
                            ) : (
                              <span className="text-[var(--text-muted)]">No</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Statutory Documents */}
            <div>
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-[var(--text-muted)]">
                  Statutory Documents ({dossier.documents.length})
                </h3>
                {dossier.documents.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {['All', 'Technical', 'Legal', 'Approvals', 'Financial', 'Migrated'].map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setDocCategory(cat)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                          docCategory === cat
                            ? 'bg-[var(--primary)] text-white'
                            : 'bg-[var(--surface-raised)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {dossier.documents.length === 0 ? (
                <EmptyNote message="No statutory document index captured in this snapshot." />
              ) : (
                <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[11px] font-black uppercase tracking-wider text-[var(--text-muted)]">
                        <th className="px-3.5 py-2.5">Category</th>
                        <th className="px-3.5 py-2.5">Document</th>
                        <th className="px-3.5 py-2.5">Upload / Cert Date</th>
                        <th className="px-3.5 py-2.5">Reference / UDIN</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {dossier.documents
                        .filter((d) => docCategory === 'All' || d.category === docCategory)
                        .map((doc) => (
                          <tr key={doc.id}>
                            <td className="px-3.5 py-2.5">
                              <span className="rounded bg-[var(--surface-raised)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                                {doc.category}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5">
                              <p className="font-bold text-[var(--text-primary)]">{doc.documentName}</p>
                              {doc.fileName && (
                                <p className="text-[11px] text-[var(--text-muted)]">{doc.fileName}</p>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 whitespace-nowrap">
                              {formatReraDate(doc.certificateDate || doc.uploadDate)}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-[11px] text-[var(--text-muted)]">
                              {doc.udinNumber || doc.dmsRefNo || '—'}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Professionals Tab */}
        {dossier && resolvedTab === 'professionals' && (
          <div className="space-y-4">
            {dossier.professionals.length === 0 ? (
              <EmptyNote message="Project professionals (Architect, Engineer, CA, Agents) were not disclosed in this snapshot." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {dossier.professionals.map((prof, idx) => (
                  <div
                    key={`${prof.role}-${prof.name}-${idx}`}
                    className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-white p-3.5 text-xs"
                  >
                    <span className="inline-flex rounded-full bg-[var(--primary-light)] px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[var(--primary-strong)]">
                      {prof.role}
                    </span>
                    <p className="mt-2 text-sm font-black text-[var(--text-primary)]">{prof.name}</p>
                    {prof.entityName && (
                      <p className="mt-0.5 text-[var(--text-secondary)]">{prof.entityName}</p>
                    )}
                    {prof.registrationNo && (
                      <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                        Reg: {prof.registrationNo}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {dossier.sroMemberships.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-black uppercase tracking-wider text-[var(--text-muted)]">
                  Self-Regulatory Organization (SRO) Memberships
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {dossier.sroMemberships.map((sro, idx) => (
                    <div
                      key={`${sro.sroBody}-${idx}`}
                      className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/50 p-3 text-xs"
                    >
                      <p className="font-bold text-[var(--text-primary)]">{sro.sroBody}</p>
                      <p className="mt-0.5 text-[var(--text-muted)]">
                        Membership: {sro.membershipNo || 'Not reported'}
                        {sro.lifetime ? ' · Lifetime' : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Complaints Tab */}
        {dossier && resolvedTab === 'complaints' && (
          <div>
            {dossier.complaints.length === 0 ? (
              <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-emerald-200 bg-emerald-50/70 p-4 text-xs font-semibold text-emerald-800">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                Zero MahaRERA complaints recorded in the latest weekly snapshot.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[11px] font-black uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="px-3.5 py-2.5">Complaint No.</th>
                      <th className="px-3.5 py-2.5">Type</th>
                      <th className="px-3.5 py-2.5">Filed By</th>
                      <th className="px-3.5 py-2.5">Filed Date</th>
                      <th className="px-3.5 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {dossier.complaints.map((c) => (
                      <tr key={c.id}>
                        <td className="px-3.5 py-2.5 font-mono font-bold text-[var(--text-primary)]">
                          {c.complaintNo}
                          {c.isEscalated && (
                            <span className="ml-2 inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-black text-rose-800">
                              <ShieldAlert className="h-3 w-3" aria-hidden="true" /> Escalated
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5">{c.complaintType}</td>
                        <td className="px-3.5 py-2.5">{c.complainantRole}</td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          {formatReraDate(c.filingDate)}
                        </td>
                        <td className="px-3.5 py-2.5 font-semibold text-[var(--text-secondary)]">
                          {c.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Weekly Changelog Tab */}
        {dossier && resolvedTab === 'changelog' && (
          <div>
            {dossier.changelog.length === 0 ? (
              <EmptyNote message="No changes detected across weekly MahaRERA snapshots yet. Future weekly diffs (possession extensions, construction progress, new filings or complaints) will appear here." />
            ) : (
              <ol className="space-y-3">
                {dossier.changelog.map((evt) => (
                  <li
                    key={evt.id}
                    className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-white p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${severityPillClass(evt.severity)}`}
                        >
                          {evt.category}
                        </span>
                        <span className="font-bold text-[var(--text-primary)]">{evt.summary}</span>
                      </div>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {formatReraDate(evt.date || evt.detectedAt)}
                      </span>
                    </div>
                    {(evt.previousValue || evt.newValue) && (
                      <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                        {evt.previousValue ? `${evt.previousValue} -> ` : ''}
                        <strong>{evt.newValue}</strong>
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>

      {/* Horizontal Prev / Next bar when multi-tab dossier is active */}
      {dossier && tabs.length > 1 && (
        <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
          {prevTab ? (
            <button
              type="button"
              onClick={() => selectTab(prevTab.id)}
              className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--primary)]"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              {prevTab.label}
            </button>
          ) : (
            <span className="w-16" />
          )}

          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {activeTabIndex + 1} / {tabs.length}
          </span>

          {nextTab ? (
            <button
              type="button"
              onClick={() => selectTab(nextTab.id)}
              className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] px-2.5 py-1.5 text-xs font-bold text-[var(--primary)] hover:bg-[var(--surface-raised)]"
            >
              {nextTab.label}
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <span className="w-16" />
          )}
        </div>
      )}
    </div>
  )
}
