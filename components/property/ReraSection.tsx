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
import { RERA_TAB_IDS, type ReraTabId } from '@/lib/project-tabs'
import type { ReraProjectDossier } from '@/lib/rera/types'
import {
  computePossessionDelta,
  formatInrCrores,
  formatReraDate,
  formatReraNumber,
  formatRelativeSync,
} from '@/lib/rera/format'
import { extractReraIdsFromString, normalizeReraId } from '@/lib/rera/capture-format'
import { isWebsiteProjectReraFresh } from '@/lib/rera/snapshot-freshness'
import {
  fetchAndCacheLiveReraDossier,
  getCachedReraDossiers,
  setCachedReraDossiers,
} from '@/lib/rera-client-cache'
import { deriveRiskFlags } from '@/lib/finance-engine'
import { centerItemInScrollStrip } from '@/lib/scroll-strip'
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
    return 'border-[var(--success)]/30 bg-[var(--success-light)] text-[var(--success)]'
  }
  if (s.includes('lapsed') || s.includes('revoked') || s.includes('abeyance')) {
    return 'border-[var(--danger)]/30 bg-[var(--danger-light)] text-[var(--danger)]'
  }
  return 'border-[var(--warning)]/30 bg-[var(--warning-light)] text-[var(--warning)]'
}

function severityPillClass(severity: 'info' | 'warning' | 'critical'): string {
  if (severity === 'critical') return 'border-[var(--danger)]/30 bg-[var(--danger-light)] text-[var(--danger)]'
  if (severity === 'warning') return 'border-[var(--warning)]/30 bg-[var(--warning-light)] text-[var(--warning)]'
  return 'border-[var(--border-strong)] bg-[var(--background)] text-[var(--text-secondary)]'
}

function EmptyNote({ message }: { message: string }) {
  return (
    <div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border-strong)] bg-[var(--background)] p-6 text-center text-xs text-[var(--text-muted)]">
      {message}
    </div>
  )
}

export default function ReraSection({
  project,
  initialDossiers,
  onOpenFinance,
}: {
  project: Project
  initialDossiers?: Record<string, ReraProjectDossier>
  onOpenFinance?: () => void
}) {
  const registrations = useMemo<ReraRegistrationEntry[]>(() => {
    const entries: ReraRegistrationEntry[] = []
    const seen = new Set<string>()

    const addEntry = (
      baseId: string,
      rawReraId: string | null | undefined,
      reraLink?: string,
      description?: string,
    ) => {
      const trimmed = (rawReraId ?? '').trim()
      if (!trimmed) return
      const extracted = extractReraIdsFromString(trimmed)
      if (extracted.length > 0) {
        extracted.forEach((norm, idx) => {
          if (seen.has(norm)) return
          seen.add(norm)
          entries.push({
            id: extracted.length === 1 ? baseId : `${baseId}-${idx}`,
            reraId: norm,
            normalizedId: norm,
            reraLink,
            description,
          })
        })
      } else {
        const key = trimmed.toUpperCase()
        if (seen.has(key)) return
        seen.add(key)
        entries.push({
          id: baseId,
          reraId: trimmed,
          normalizedId: normalizeReraId(trimmed),
          reraLink,
          description,
        })
      }
    }

    // Merge both multi-phase registrations AND primary reraId so neither ever masks the other.
    for (const reg of project.reraRegistrations ?? []) {
      addEntry(reg.id || 'reg', reg.reraId, reg.reraLink, reg.description)
    }
    if (project.reraId) {
      addEntry('primary', project.reraId, project.reraLink, undefined)
    }
    return entries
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

  const [selectedRegIndex, setSelectedRegIndex] = useState(() => {
    if (typeof window === 'undefined') return 0
    const paramId = new URLSearchParams(window.location.search).get('reraId')?.trim().toUpperCase()
    if (!paramId) return 0
    const idx = registrations.findIndex(
      (r) => r.normalizedId === paramId || r.reraId.trim().toUpperCase() === paramId,
    )
    return idx >= 0 ? idx : 0
  })
  const [dossiersById, setDossiersById] = useState<Record<string, ReraProjectDossier>>(() => ({
    ...getCachedReraDossiers(queryIds),
    ...(initialDossiers ?? {}),
  }))
  const [loadedQueryKey, setLoadedQueryKey] = useState<string | null>(() => {
    if (queryIds.length === 0) return ''
    const initial = { ...getCachedReraDossiers(queryIds), ...(initialDossiers ?? {}) }
    return queryIds.every((id) => Boolean(initial[id])) ? queryIds.join(',') : null
  })
  const [liveRetryTick, setLiveRetryTick] = useState(0)
  const [settledLiveTick, setSettledLiveTick] = useState<Record<string, number>>({})
  const [liveSyncError, setLiveSyncError] = useState<Record<string, string>>({})
  const staleRefreshTriggeredRef = useRef<Set<string>>(new Set())

  // Persist any SSR-preloaded dossiers into the browser/webapp cache for instant repeat visits.
  useEffect(() => {
    if (initialDossiers && Object.keys(initialDossiers).length > 0) {
      setCachedReraDossiers(initialDossiers)
    }
  }, [initialDossiers])
  const [activeTab, setActiveTab] = useState<ReraTabId>(() => {
    if (typeof window === 'undefined') return 'overview'
    const raw = new URLSearchParams(window.location.search).get('reraTab')?.trim().toLowerCase()
    if (!raw) return 'overview'
    const mapped = raw === 'activity' ? 'changelog' : raw
    return (RERA_TAB_IDS as readonly string[]).includes(mapped) ? (mapped as ReraTabId) : 'overview'
  })
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [expandedBuildings, setExpandedBuildings] = useState<Record<number, boolean>>({ 0: true })
  const [docCategory, setDocCategory] = useState<string>('All')
  const tabsRef = useRef<HTMLDivElement>(null)

  const queryKey = queryIds.join(',')

  const missingFromBrowserCache = useMemo(
    () => queryIds.filter((id) => !dossiersById[id]),
    [queryIds, dossiersById],
  )
  const storedLoaded = !queryKey || loadedQueryKey === queryKey || missingFromBrowserCache.length === 0
  const loading = Boolean(queryKey) && !storedLoaded

  useEffect(() => {
    if (!queryKey) return
    const cachedLocally = getCachedReraDossiers(queryIds)
    const missingIds = queryIds.filter((id) => !cachedLocally[id])
    if (missingIds.length === 0) return

    let alive = true
    fetch(`/api/rera-dossiers?ids=${encodeURIComponent(missingIds.join(','))}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed to load RERA dossiers'))))
      .then((payload: { dossiers?: Record<string, ReraProjectDossier> }) => {
        if (!alive) return
        const fetched = payload.dossiers ?? {}
        setCachedReraDossiers(fetched)
        setDossiersById((prev) => ({ ...cachedLocally, ...prev, ...fetched }))
      })
      .catch(() => {
        // Keep any cached dossiers intact; automatic live fallback below handles missing IDs.
      })
      .finally(() => {
        if (alive) setLoadedQueryKey(queryKey)
      })
    return () => {
      alive = false
    }
  }, [queryKey, queryIds])

  const activeReg = registrations[selectedRegIndex] ?? registrations[0]
  const activeNormalizedId = activeReg?.normalizedId ?? null
  const dossier = activeNormalizedId ? dossiersById[activeNormalizedId] ?? null : null
  const needsLiveSync = Boolean(storedLoaded && activeNormalizedId && !dossier)
  const isLiveSettled = activeNormalizedId ? settledLiveTick[activeNormalizedId] === liveRetryTick : true
  const isLiveSyncing = needsLiveSync && !isLiveSettled
  const activeSyncError = activeNormalizedId ? liveSyncError[activeNormalizedId] ?? null : null

  // Automatically fetch once per unsynced RERA ID via `/api/lookup` (which persists to
  // Supabase + Redis for all users) and store in the browser/webapp cache — no manual
  // admin Fetch button required.
  useEffect(() => {
    if (!needsLiveSync || isLiveSettled || !activeNormalizedId) return
    let alive = true
    const reraId = activeNormalizedId
    const tick = liveRetryTick

    fetchAndCacheLiveReraDossier(reraId)
      .then((fetchedDossier) => {
        if (!alive) return
        setDossiersById((prev) => ({ ...prev, [reraId]: fetchedDossier }))
        setLiveSyncError((prev) => {
          if (!prev[reraId]) return prev
          const next = { ...prev }
          delete next[reraId]
          return next
        })
      })
      .catch((err) => {
        if (!alive) return
        const message =
          err instanceof Error ? err.message : 'Live MahaRERA lookup is temporarily unavailable.'
        setLiveSyncError((prev) => ({ ...prev, [reraId]: message }))
      })
      .finally(() => {
        if (alive) {
          setSettledLiveTick((prev) => ({ ...prev, [reraId]: tick }))
        }
      })

    return () => {
      alive = false
    }
  }, [needsLiveSync, isLiveSettled, activeNormalizedId, liveRetryTick])

  // Website property 1-day (24h) crowd-powered freshness policy:
  // If a stored dossier is already displayed but >= 1 day old (or partial >= 30m),
  // silently fetch fresh MahaRERA data in the background to update the website DB & caches.
  useEffect(() => {
    if (!activeNormalizedId || !dossier) return
    if (staleRefreshTriggeredRef.current.has(activeNormalizedId)) return
    if (isWebsiteProjectReraFresh(dossier.lastSyncedAt, Date.now(), dossier.fieldCompleteness)) {
      return
    }
    staleRefreshTriggeredRef.current.add(activeNormalizedId)
    let alive = true
    const reraId = activeNormalizedId

    fetchAndCacheLiveReraDossier(reraId, { refresh: true })
      .then((freshDossier) => {
        if (!alive) return
        setDossiersById((prev) => ({ ...prev, [reraId]: freshDossier }))
      })
      .catch(() => {
        // Keep displaying the existing stored dossier if MahaRERA is temporarily unreachable.
      })

    return () => {
      alive = false
    }
  }, [activeNormalizedId, dossier])

  const retryLiveSync = (reraId: string) => {
    setLiveSyncError((prev) => {
      if (!prev[reraId]) return prev
      const next = { ...prev }
      delete next[reraId]
      return next
    })
    setLiveRetryTick((n) => n + 1)
  }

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
    const container = tabsRef.current
    const el = container?.querySelector<HTMLElement>(`[data-rera-tab="${id}"]`)
    centerItemInScrollStrip(container, el)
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
            <h3 className="text-sm font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
              What this means for your loan
            </h3>
            {onOpenFinance && (
              <button
                type="button"
                onClick={onOpenFinance}
                className="text-xs font-semibold text-[var(--primary-strong)] hover:underline"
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
          <span className="text-xs font-semibold text-[var(--text-muted)]">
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
                className={`inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                  active
                    ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="font-mono">{reg.reraId}</span>
                {reg.description && (
                  <span className={active ? 'text-white/80' : 'text-[var(--text-muted)]'}>
                    ({reg.description})
                  </span>
                )}
                {hasData && (
                  <Check
                    className={`h-3 w-3 shrink-0 ${active ? 'text-white' : 'text-[var(--success)]'}`}
                    aria-hidden="true"
                  />
                )}
              </button>
            )
          })}
        </div>
      )}

      {/* Active Registration Banner & Sync Metadata */}
      {activeReg && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              RERA No.
            </span>
            <span className="font-mono text-sm font-semibold text-[var(--text-primary)]">
              {activeReg.reraId}
            </span>
            <button
              type="button"
              onClick={() => copyReraId(activeReg.reraId)}
              aria-label={`Copy RERA ID ${activeReg.reraId}`}
              className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--primary-strong)] transition-colors duration-150"
            >
              {copiedId === activeReg.reraId ? (
                <>
                  <Check className="h-3 w-3 text-[var(--success)]" aria-hidden="true" />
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
                className={`inline-flex items-center rounded-[var(--radius-xs)] border px-2 py-0.5 text-[11px] font-semibold ${statusPillClass(dossier.status)}`}
              >
                {dossier.status}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
            {loading || isLiveSyncing ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                <span className="h-2 w-2 rounded-full bg-[var(--primary-strong)] animate-pulse" aria-hidden="true" />
                {isLiveSyncing ? 'Syncing live MahaRERA dossier...' : 'Loading MahaRERA dossier...'}
              </span>
            ) : dossier ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                <Clock className="h-3.5 w-3.5 text-[var(--primary-strong)]" aria-hidden="true" />
                Updated {formatRelativeSync(dossier.lastSyncedAt)}
              </span>
            ) : (
              <span>Basic RERA record, MahaRERA dossier pending sync</span>
            )}
            {(dossier?.officialMahaReraUrl || activeReg.reraLink) && (
              <a
                href={dossier?.officialMahaReraUrl || activeReg.reraLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[var(--primary-strong)] hover:underline"
              >
                Official Portal <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      )}

      {/* KPI Strip: full data OR layout-matched skeleton so the section never pops in */}
      {dossier ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 animate-fade-in">
          <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3.5">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Timeline status
            </p>
            <p
              className={`mt-1 text-sm font-bold ${
                delta?.isExtended ? 'text-[var(--warning)]' : 'text-[var(--success)]'
              }`}
            >
              {delta?.label ?? 'Not reported'}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
              Orig: {formatReraDate(dossier.originalCompletionDate)}
            </p>
          </div>

          <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3.5">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Revised completion
            </p>
            <p className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)]">
              {formatReraDate(dossier.revisedCompletionDate)}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
              Reg: {formatReraDate(dossier.registrationDate)}
            </p>
          </div>

          <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3.5">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Total inventory
            </p>
            <p className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)]">
              {dossier.totalUnits > 0 ? `${formatReraNumber(dossier.totalUnits)} Units` : 'Not reported'}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              {dossier.totalBuildings > 0
                ? `${dossier.totalBuildings} building${dossier.totalBuildings === 1 ? '' : 's'}`
                : 'Building count N/A'}
            </p>
          </div>

          <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3.5">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Units sold
            </p>
            <p className="mt-1 font-mono text-sm font-semibold text-[var(--text-primary)]">
              {soldPct !== null ? `${soldPct}% (${formatReraNumber(dossier.soldUnits)})` : 'Not reported'}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
              {dossier.totalUnits > 0
                ? `${formatReraNumber(Math.max(0, dossier.totalUnits - dossier.soldUnits))} unsold`
                : 'Sales ledger N/A'}
            </p>
          </div>

          <div className="col-span-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:col-span-1">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Legal &amp; complaints
            </p>
            <p
              className={`mt-1 text-sm font-bold ${
                dossier.complaints.length > 0 || dossier.litigations.length > 0
                  ? 'text-[var(--warning)]'
                  : 'text-[var(--success)]'
              }`}
            >
              <span className="font-mono">{dossier.complaints.length}</span> Complaint{dossier.complaints.length === 1 ? '' : 's'},{' '}
              <span className="font-mono">{dossier.litigations.length}</span> Case{dossier.litigations.length === 1 ? '' : 's'}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              <span className="font-mono">{dossier.documents.length}</span> statutory docs
            </p>
          </div>
        </div>
      ) : (loading || isLiveSyncing) ? (
        <div
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
          aria-busy="true"
          aria-label="Loading MahaRERA KPI metrics"
        >
          {['Timeline status', 'Revised completion', 'Total inventory', 'Units sold', 'Legal & complaints'].map(
            (label, idx) => (
              <div
                key={label}
                className={`rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3.5 ${
                  idx === 4 ? 'col-span-2 sm:col-span-1' : ''
                }`}
              >
                <p className="text-xs font-medium text-[var(--text-muted)]">{label}</p>
                <div className="mt-2 h-4 w-24 rounded shimmer" />
                <div className="mt-2 h-3 w-20 rounded shimmer" />
              </div>
            ),
          )}
        </div>
      ) : null}

      {/* Horizontal Sub-Tabs (real tabs when loaded, stable skeleton strip while syncing) */}
      {!dossier && (loading || isLiveSyncing) && (
        <div className="flex gap-1.5 overflow-hidden pb-1" aria-hidden="true">
          {[116, 108, 130, 122, 134, 104].map((width) => (
            <div
              key={width}
              style={{ width }}
              className="h-9 shrink-0 rounded-[var(--radius-xs)] border border-[var(--border)] shimmer"
            />
          ))}
        </div>
      )}
      {dossier && (
        <div className="flex items-center gap-2">
          {tabs.length > 1 && (
            <button
              type="button"
              onClick={() => prevTab && selectTab(prevTab.id)}
              disabled={!prevTab}
              aria-label={prevTab ? `Switch to ${prevTab.label}` : 'Previous RERA section'}
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] transition-colors hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <div
            ref={tabsRef}
            role="tablist"
            aria-label="RERA dossier sections"
            className="flex flex-1 gap-1.5 overflow-x-auto pb-1 scrollbar-hide"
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
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border px-3.5 py-2 text-xs font-semibold transition-colors duration-150 ${
                    active
                      ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white shadow-[var(--shadow-sm)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden={true} />
                  <span>{tab.label}</span>
                  {tab.badge != null && tab.badge > 0 && (
                    <span
                      className={`rounded-[var(--radius-xs)] px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none ${
                        active ? 'bg-white/20 text-white' : 'bg-[var(--background)] text-[var(--text-primary)]'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          {tabs.length > 1 && (
            <button
              type="button"
              onClick={() => nextTab && selectTab(nextTab.id)}
              disabled={!nextTab}
              aria-label={nextTab ? `Switch to ${nextTab.label}` : 'Next RERA section'}
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] transition-colors hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Active Tab Content */}
      <div className="space-y-5">
        {resolvedTab === 'overview' && (
          <div className="space-y-6">
            {/* QR Cards */}
            <div>
              <h3 className="mb-3 text-sm font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                RERA registration &amp; verification QR
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {registrations.map((reg) => {
                  const link =
                    reg.reraLink ||
                    (reg.normalizedId ? dossiersById[reg.normalizedId]?.officialMahaReraUrl : undefined)
                  return (
                    <div
                      key={reg.id}
                      className="flex items-center gap-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-4"
                    >
                      {link ? (
                        <a
                          href={link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group shrink-0"
                          title={`Open RERA portal for ${reg.reraId}`}
                        >
                          <div className="flex h-24 w-24 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-1 transition-shadow duration-150 group-hover:shadow-[var(--shadow-sm)]">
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
                        <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-2 text-center text-[11px] text-[var(--text-muted)]">
                          No RERA link
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-[var(--text-muted)]">
                          RERA No.
                        </p>
                        <p className="mt-0.5 break-all font-mono text-sm font-semibold text-[var(--text-primary)]">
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
                            className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary-strong)] hover:underline"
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
                <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <h3 className="border-b border-[var(--border)] pb-2 text-xs font-semibold text-[var(--text-muted)]">
                    Promoter &amp; filing identity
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

                <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <h3 className="border-b border-[var(--border)] pb-2 text-xs font-semibold text-[var(--text-muted)]">
                    Land area, FSI &amp; boundaries
                  </h3>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <div>
                      <dt className="text-[var(--text-muted)]">Plot / Survey No.</dt>
                      <dd className="font-mono font-semibold text-[var(--text-primary)]">
                        {dossier.land.plotNumber || 'Not reported'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Total Land Area</dt>
                      <dd className="font-mono font-semibold text-[var(--text-primary)]">
                        {dossier.land.landAreaSqm > 0
                          ? `${formatReraNumber(dossier.land.landAreaSqm)} sq.m`
                          : 'Not reported'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Permissible FSI</dt>
                      <dd className="font-mono font-semibold text-[var(--text-primary)]">
                        {dossier.land.totalPermissibleFsiSqm > 0
                          ? `${formatReraNumber(dossier.land.totalPermissibleFsiSqm)} sq.m`
                          : 'Not reported'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Proposed Built-up</dt>
                      <dd className="font-mono font-semibold text-[var(--text-primary)]">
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
                          <span>N: {dossier.boundaries.north || '-'}</span>
                          <span>S: {dossier.boundaries.south || '-'}</span>
                          <span>E: {dossier.boundaries.east || '-'}</span>
                          <span>W: {dossier.boundaries.west || '-'}</span>
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              </div>
            ) : (loading || isLiveSyncing) ? (
              <div className="grid gap-4 lg:grid-cols-2" aria-busy="true">
                <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <h3 className="border-b border-[var(--border)] pb-2 text-xs font-semibold text-[var(--text-muted)]">
                    Promoter &amp; filing identity
                  </h3>
                  <div className="mt-3 space-y-2.5">
                    {[72, 56, 48, 84].map((w) => (
                      <div key={w} className="flex items-center justify-between gap-4">
                        <div className="h-3 w-24 rounded shimmer" />
                        <div className="h-3 rounded shimmer" style={{ width: `${w}%`, maxWidth: 180 }} />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-4">
                  <h3 className="border-b border-[var(--border)] pb-2 text-xs font-semibold text-[var(--text-muted)]">
                    Land area, FSI &amp; boundaries
                  </h3>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="space-y-1.5">
                        <div className="h-2.5 w-20 rounded shimmer" />
                        <div className="h-3.5 w-28 rounded shimmer" />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              (
                <div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border-strong)] bg-[var(--background)] p-4 text-xs text-[var(--text-secondary)]">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-[var(--text-primary)]">
                        Detailed MahaRERA Dossier Pending Sync
                      </p>
                      <p className="mt-1 text-[var(--text-muted)]">
                        {activeSyncError
                          ? `${activeSyncError} `
                          : ''}
                        Building-level construction milestones, unit sales ledger, designated 70% RERA escrow bank, statutory documents, complaints, and weekly changelog will appear here once synced for{' '}
                        <span className="font-mono font-semibold text-[var(--text-primary)]">
                          {activeReg?.reraId}
                        </span>
                        .
                      </p>
                    </div>
                    {activeNormalizedId && (
                      <button
                        type="button"
                        onClick={() => retryLiveSync(activeNormalizedId)}
                        className="inline-flex min-h-9 shrink-0 cursor-pointer items-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
                      >
                        Retry live sync
                      </button>
                    )}
                  </div>
                </div>
              )
            )}

            {/* Loan Risk Bridge (preserved from previous RERA tab) */}
            <div className="space-y-3 border-t border-[var(--border)] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                  What this means for your home loan
                </h3>
                {onOpenFinance && (
                  <button
                    type="button"
                    onClick={onOpenFinance}
                    className="text-xs font-semibold text-[var(--primary-strong)] hover:underline"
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
                    className="overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)]"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedBuildings((prev) => ({ ...prev, [idx]: !prev[idx] }))
                      }
                      className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left hover:bg-[var(--background)] transition-colors duration-150"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--text-primary)]">
                          {b.buildingName}
                          {b.wingName && b.wingName !== 'NA' ? ` (Wing ${b.wingName})` : ''}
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
                          <div className="flex justify-between text-[11px] font-semibold">
                            <span className="text-[var(--text-muted)]">Progress</span>
                            <span className="font-mono text-[var(--primary-strong)]">{b.overallMilestonePct}%</span>
                          </div>
                          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-raised)]">
                            <div
                              className="h-full rounded-full bg-[var(--primary-strong)]"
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
                      <div className="border-t border-[var(--border)] bg-[var(--background)] p-4">
                        {b.activities.length === 0 ? (
                          <p className="text-xs text-[var(--text-muted)]">
                            No granular activity checklist reported for this building.
                          </p>
                        ) : (
                          <div className="grid gap-2 sm:grid-cols-2">
                            {b.activities.map((act, aIdx) => (
                              <div
                                key={`${act.activityName}-${aIdx}`}
                                className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-2.5 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-[var(--text-primary)]">
                                    {act.activityName}
                                  </span>
                                  <span className="shrink-0 font-mono font-semibold text-[var(--primary-strong)]">
                                    {act.percentComplete}%
                                  </span>
                                </div>
                                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-raised)]">
                                  <div
                                    className="h-full rounded-full bg-[var(--success)]"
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
                  <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)]">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border)] bg-[var(--background)] text-xs font-semibold text-[var(--text-muted)]">
                          <th className="px-3.5 py-2.5">Building / Wing</th>
                          <th className="px-3.5 py-2.5 text-right">Sanctioned floors</th>
                          <th className="px-3.5 py-2.5 text-right">Proposed floors</th>
                          <th className="px-3.5 py-2.5 text-right">Residential</th>
                          <th className="px-3.5 py-2.5 text-right">Non-Res</th>
                          <th className="px-3.5 py-2.5 text-right">Total units</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {dossier.buildings.map((row, idx) => (
                          <tr key={`${row.buildingName}-${row.wingName}-${idx}`}>
                            <td className="px-3.5 py-2.5 font-bold text-[var(--text-primary)]">
                              {row.buildingName}
                              {row.wingName && row.wingName !== 'NA' ? ` (${row.wingName})` : ''}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono">{row.floorsSanctioned}</td>
                            <td className="px-3.5 py-2.5 text-right font-mono">{row.floorsProposed}</td>
                            <td className="px-3.5 py-2.5 text-right font-mono">{formatReraNumber(row.residentialUnits)}</td>
                            <td className="px-3.5 py-2.5 text-right font-mono">{formatReraNumber(row.nonResidentialUnits)}</td>
                            <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-[var(--text-primary)]">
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
                    <h3 className="mb-2 text-xs font-semibold text-[var(--text-muted)]">
                      Declared parking allocation
                    </h3>
                    <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)]">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[var(--border)] bg-[var(--background)] text-xs font-semibold text-[var(--text-muted)]">
                            <th className="px-3.5 py-2.5">Building</th>
                            <th className="px-3.5 py-2.5">Parking type</th>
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
                              <td className="px-3.5 py-2.5 text-right font-mono">{formatReraNumber(p.twoWheelerTotal)}</td>
                              <td className="px-3.5 py-2.5 text-right font-mono">{formatReraNumber(p.fourWheelerTotal)}</td>
                              <td className="px-3.5 py-2.5 text-right font-mono">{formatReraNumber(p.visitorParking)}</td>
                              <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-[var(--text-primary)]">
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
              <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--background)] text-xs font-semibold text-[var(--text-muted)]">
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
                          <td className="px-3.5 py-2.5 text-right font-mono">{formatReraNumber(s.total)}</td>
                          <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-[var(--success)]">
                            {formatReraNumber(s.sold)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono">{formatReraNumber(s.unsold)}</td>
                          <td className="px-3.5 py-2.5 text-right font-mono">{formatReraNumber(s.booked)}</td>
                          <td className="px-3.5 py-2.5 text-right font-mono">{formatReraNumber(s.mortgaged)}</td>
                          <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-[var(--primary-strong)]">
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
              <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--background)] text-xs font-semibold text-[var(--text-muted)]">
                      <th className="px-3.5 py-2.5">Building / Cost head</th>
                      <th className="px-3.5 py-2.5 text-right">Estimated</th>
                      <th className="px-3.5 py-2.5 text-right">Incurred</th>
                      <th className="px-3.5 py-2.5 text-right">Balance</th>
                      <th className="px-3.5 py-2.5 text-right">Work done</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {dossier.financials.buildingCosts.map((c, idx) => (
                      <tr key={`${c.buildingName}-${idx}`}>
                        <td className="px-3.5 py-2.5 font-bold text-[var(--text-primary)]">
                          {c.buildingName}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono">{formatInrCrores(c.estimatedCostInr)}</td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-[var(--success)] font-semibold">
                          {formatInrCrores(c.costIncurredInr)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono">{formatInrCrores(c.balanceCostInr)}</td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-[var(--primary-strong)]">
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
              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-4">
                <h3 className="text-xs font-semibold text-[var(--text-muted)]">
                  Designated 70% RERA escrow bank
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

              <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-4">
                <h3 className="text-xs font-semibold text-[var(--text-muted)]">
                  Declared encumbrances / charges
                </h3>
                {dossier.financials.encumbrances.length > 0 ? (
                  <ul className="mt-2 space-y-2 text-xs">
                    {dossier.financials.encumbrances.map((enc, idx) => (
                      <li key={`${enc.lenderName}-${idx}`} className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-2.5">
                        <p className="font-bold text-[var(--text-primary)]">{enc.lenderName}</p>
                        {enc.assetDetails && (
                          <p className="mt-0.5 text-[var(--text-secondary)]">{enc.assetDetails}</p>
                        )}
                        <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                          CERSAI: {enc.cersaiDeclared ? 'Declared' : 'Not declared'}
                          {enc.uploadDate ? ` (${formatReraDate(enc.uploadDate)})` : ''}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-xs text-[var(--success)] font-medium">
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
              <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                Disclosed litigations ({dossier.litigations.length})
              </h3>
              {dossier.litigations.length === 0 ? (
                <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--success)]/30 bg-[var(--success-light)] p-3.5 text-xs font-semibold text-[var(--success)]">
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  No pending court litigations disclosed in the latest MahaRERA filing.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--background)] text-xs font-semibold text-[var(--text-muted)]">
                        <th className="px-3.5 py-2.5">Case</th>
                        <th className="px-3.5 py-2.5">Court / Bench</th>
                        <th className="px-3.5 py-2.5">Type</th>
                        <th className="px-3.5 py-2.5">Injunction</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {dossier.litigations.map((lit) => (
                        <tr key={lit.id}>
                          <td className="px-3.5 py-2.5 font-mono font-semibold text-[var(--text-primary)]">
                            {lit.caseNumber}/{lit.year}
                          </td>
                          <td className="px-3.5 py-2.5">
                            {lit.courtName}
                            {lit.city ? ` (${lit.city})` : ''}
                          </td>
                          <td className="px-3.5 py-2.5">{lit.caseType}</td>
                          <td className="px-3.5 py-2.5">
                            {lit.injunctionPassed ? (
                              <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--danger)]/30 bg-[var(--danger-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--danger)]">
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
                <h3 className="text-xs font-semibold text-[var(--text-muted)]">
                  Statutory documents ({dossier.documents.length})
                </h3>
                {dossier.documents.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {['All', 'Technical', 'Legal', 'Approvals', 'Financial', 'Migrated'].map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setDocCategory(cat)}
                        className={`rounded-[var(--radius-xs)] border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 ${
                          docCategory === cat
                            ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
                <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)]">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--background)] text-xs font-semibold text-[var(--text-muted)]">
                        <th className="px-3.5 py-2.5">Category</th>
                        <th className="px-3.5 py-2.5">Document</th>
                        <th className="px-3.5 py-2.5">Upload / Cert date</th>
                        <th className="px-3.5 py-2.5">Reference / UDIN</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {dossier.documents
                        .filter((d) => docCategory === 'All' || d.category === docCategory)
                        .map((doc) => (
                          <tr key={doc.id}>
                            <td className="px-3.5 py-2.5">
                              <span className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                                {doc.category}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5">
                              <p className="font-bold text-[var(--text-primary)]">{doc.documentName}</p>
                              {doc.fileName && (
                                <p className="text-[11px] text-[var(--text-muted)]">{doc.fileName}</p>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 whitespace-nowrap font-mono">
                              {formatReraDate(doc.certificateDate || doc.uploadDate)}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-[11px] text-[var(--text-muted)]">
                              {doc.udinNumber || doc.dmsRefNo || '-'}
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
                    className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3.5 text-xs"
                  >
                    <span className="inline-flex rounded-[var(--radius-xs)] border border-[var(--primary-strong)]/20 bg-[var(--primary-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary-strong)]">
                      {prof.role}
                    </span>
                    <p className="mt-2 text-sm font-bold text-[var(--text-primary)]">{prof.name}</p>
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
                <h3 className="mb-2 text-xs font-semibold text-[var(--text-muted)]">
                  Self-Regulatory Organization (SRO) memberships
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {dossier.sroMemberships.map((sro, idx) => (
                    <div
                      key={`${sro.sroBody}-${idx}`}
                      className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3 text-xs"
                    >
                      <p className="font-bold text-[var(--text-primary)]">{sro.sroBody}</p>
                      <p className="mt-0.5 text-[var(--text-muted)]">
                        Membership: <span className="font-mono">{sro.membershipNo || 'Not reported'}</span>
                        {sro.lifetime ? ' (Lifetime)' : ''}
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
              <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--success)]/30 bg-[var(--success-light)] p-4 text-xs font-semibold text-[var(--success)]">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                Zero MahaRERA complaints recorded in the latest weekly snapshot.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--background)] text-xs font-semibold text-[var(--text-muted)]">
                      <th className="px-3.5 py-2.5">Complaint No.</th>
                      <th className="px-3.5 py-2.5">Type</th>
                      <th className="px-3.5 py-2.5">Filed by</th>
                      <th className="px-3.5 py-2.5">Filed date</th>
                      <th className="px-3.5 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {dossier.complaints.map((c) => (
                      <tr key={c.id}>
                        <td className="px-3.5 py-2.5 font-mono font-semibold text-[var(--text-primary)]">
                          {c.complaintNo}
                          {c.isEscalated && (
                            <span className="ml-2 inline-flex items-center gap-0.5 rounded-[var(--radius-xs)] border border-[var(--danger)]/30 bg-[var(--danger-light)] px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[var(--danger)]">
                              <ShieldAlert className="h-3 w-3" aria-hidden="true" /> Escalated
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5">{c.complaintType}</td>
                        <td className="px-3.5 py-2.5">{c.complainantRole}</td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap font-mono">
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
                    className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex rounded-[var(--radius-xs)] border px-2 py-0.5 text-[11px] font-semibold ${severityPillClass(evt.severity)}`}
                        >
                          {evt.category}
                        </span>
                        <span className="font-bold text-[var(--text-primary)]">{evt.summary}</span>
                      </div>
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">
                        {formatReraDate(evt.date || evt.detectedAt)}
                      </span>
                    </div>
                    {(evt.previousValue || evt.newValue) && (
                      <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                        {evt.previousValue ? `${evt.previousValue} to ` : ''}
                        <strong className="font-semibold text-[var(--text-primary)]">{evt.newValue}</strong>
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
              className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--background)] hover:text-[var(--primary-strong)] transition-colors duration-150"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              {prevTab.label}
            </button>
          ) : (
            <span className="w-16" />
          )}

          <span className="font-mono text-xs font-semibold text-[var(--text-muted)]">
            {activeTabIndex + 1} / {tabs.length}
          </span>

          {nextTab ? (
            <button
              type="button"
              onClick={() => selectTab(nextTab.id)}
              className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] px-2.5 py-1.5 text-xs font-semibold text-[var(--primary-strong)] hover:bg-[var(--background)] transition-colors duration-150"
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
