'use client'

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Download,
  Inbox,
  Keyboard,
  LayoutGrid,
  List,
  TriangleAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import Button from '@/components/ui/Button'
import PageHeader from '@/components/admin/ui/PageHeader'
import EmptyState from '@/components/admin/ui/EmptyState'
import Modal from '@/components/admin/ui/Modal'
import LeadFilters from '@/components/admin/leads/LeadFilters'
import LeadTable from '@/components/admin/leads/LeadTable'
import LeadBoard from '@/components/admin/leads/LeadBoard'
import LeadDrawer from '@/components/admin/leads/LeadDrawer'
import BulkActions from '@/components/admin/leads/BulkActions'
import StatusDialog from '@/components/admin/leads/StatusDialog'
import type { StatusSubmit } from '@/components/admin/leads/StatusDialog'
import { adminFetch } from '@/lib/admin-fetch'
import { useUrlState } from '@/hooks/useUrlState'
import { useAdvisors } from '@/hooks/useAdvisors'
import { refreshAdminCounts } from '@/hooks/useAdminCounts'
import { clearFiltersPatch, LEAD_URL_DEFAULTS, type LeadUrlState } from '@/lib/lead-views'
import type { AdminLead, LeadCounts, LeadListResponse, LeadStatus } from '@/types/admin-lead'

const SHORTCUTS = [
  { keys: '/', label: 'Focus search' },
  { keys: 'b', label: 'Switch between list and board' },
  { keys: '?', label: 'Show this shortcut list' },
  { keys: 'Esc', label: 'Clear selection or close a panel' },
]

const PAGE_SIZE_OPTIONS = [20, 50, 100]

export default function AdminLeadsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LeadsPageContent />
    </Suspense>
  )
}

function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="shimmer h-12 w-64 rounded-[var(--radius)]" />
      <div className="shimmer h-10 w-full rounded-[var(--radius-xs)]" />
      <div className="shimmer h-72 rounded-[var(--radius)]" />
    </div>
  )
}

function LeadsPageContent() {
  const [state, setState] = useUrlState<LeadUrlState>(LEAD_URL_DEFAULTS)
  const advisors = useAdvisors()
  const searchRef = useRef<HTMLInputElement>(null)
  const [searchDraft, setSearchDraft] = useState(state.search)
  const [prevSearch, setPrevSearch] = useState(state.search)
  if (prevSearch !== state.search) {
    setPrevSearch(state.search)
    setSearchDraft(state.search)
  }
  const [leads, setLeads] = useState<AdminLead[]>([])
  const [total, setTotal] = useState(0)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [errorState, setErrorState] = useState<{ key: string; message: string } | null>(null)
  const [counts, setCounts] = useState<LeadCounts | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [openLeadId, setOpenLeadId] = useState<string | null>(state.lead || null)
  const [prevLeadParam, setPrevLeadParam] = useState(state.lead)
  if (prevLeadParam !== state.lead) {
    setPrevLeadParam(state.lead)
    if (state.lead) setOpenLeadId(state.lead)
  }
  const [pendingMove, setPendingMove] = useState<AdminLead | null>(null)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const isBoard = state.mode === 'board'
  const pageSize = isBoard ? 100 : Number(state.pageSize) || 20

  const query = useMemo(() => {
    const params = new URLSearchParams()
    const keys: (keyof LeadUrlState)[] = [
      'search', 'status', 'intent', 'assigned', 'journey', 'uncontacted', 'scope', 'sort',
    ]
    for (const key of keys) {
      const value = state[key]
      if (value) params.set(key, value)
    }
    // The bare Today view implies due-or-overdue. Any explicit filter makes
    // the view custom, so this never hides results from other links.
    const impliedToday = state.view === 'today'
      && !state.followUp
      && !state.search
      && !state.status
      && !state.intent
      && !state.assigned
      && !state.journey
      && !state.uncontacted
      && !state.scope
    const followUp = state.followUp || (impliedToday ? 'due' : '')
    if (followUp) params.set('followUp', followUp)
    params.set('page', state.page)
    params.set('pageSize', String(pageSize))
    return params.toString()
  }, [state, pageSize])

  const [prevQuery, setPrevQuery] = useState(query)
  if (prevQuery !== query) {
    setPrevQuery(query)
    setSelected(new Set())
  }

  const requestKey = `${query}|${refreshKey}`
  const loading = loadedKey !== requestKey
  const error = errorState?.key === requestKey ? errorState.message : ''

  const refresh = useCallback(() => {
    setRefreshKey((value) => value + 1)
    refreshAdminCounts()
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchDraft.trim()
      if (trimmed !== state.search) {
        setState({ search: trimmed, page: '1', view: 'custom' })
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [searchDraft, state.search, setState])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    adminFetch(`/api/admin/leads?${query}`, { signal: controller.signal })
      .then(async (res) => {
        const data = await res.json().catch(() => null) as (LeadListResponse & { error?: string }) | null
        if (!active) return
        if (!res.ok || !data) {
          setErrorState({ key: requestKey, message: data?.error ?? 'Could not load leads' })
          setLeads([])
          setTotal(0)
          return
        }
        setErrorState(null)
        setLeads(data.leads ?? [])
        setTotal(data.total ?? 0)
      })
      .catch((err) => {
        if (!active || (err as Error).name === 'AbortError') return
        setErrorState({ key: requestKey, message: 'Could not load leads' })
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [query, requestKey])

  useEffect(() => {
    let alive = true
    adminFetch('/api/admin/leads/counts')
      .then(async (res) => {
        if (!res.ok) return
        const data = await res.json() as Partial<LeadCounts>
        if (alive) {
          setCounts({
            all: Number(data.all) || 0,
            coldPool: Number(data.coldPool) || 0,
            activeConsultations: Number(data.activeConsultations) || 0,
            uncontacted: Number(data.uncontacted) || 0,
            hotUncontacted: Number(data.hotUncontacted) || 0,
            overdue: Number(data.overdue) || 0,
            stale: Number(data.stale) || 0,
            dueToday: Number(data.dueToday) || 0,
            unassigned: Number(data.unassigned) || 0,
            siteVisitsThisWeek: Number(data.siteVisitsThisWeek) || 0,
          })
        }
      })
      .catch(() => undefined)
    return () => { alive = false }
  }, [refreshKey])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (document.querySelector('[aria-modal="true"]')) return
      const target = event.target as HTMLElement
      const typing = target.tagName === 'INPUT'
        || target.tagName === 'TEXTAREA'
        || target.tagName === 'SELECT'
        || target.isContentEditable

      if (event.key === '/' && !typing) {
        event.preventDefault()
        searchRef.current?.focus()
        return
      }
      if (event.key === '?' && !typing) {
        event.preventDefault()
        setShortcutsOpen((value) => !value)
        return
      }
      if (event.key === 'b' && !typing) {
        event.preventDefault()
        setState({ mode: state.mode === 'board' ? 'list' : 'board' })
        return
      }
      if (event.key === 'Escape') {
        setSelected(new Set())
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setState, state.mode])

  const toggleRow = (id: string) => {
    setSelected((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAll = (checked: boolean) => {
    setSelected(checked ? new Set(leads.map((lead) => lead.id)) : new Set())
  }

  const openLead = useCallback((id: string) => {
    setOpenLeadId(id)
    setState({ lead: id })
  }, [setState])

  const closeLead = useCallback(() => {
    setOpenLeadId(null)
    if (state.lead) setState({ lead: '' })
  }, [setState, state.lead])

  const exportCsv = () => {
    const params = new URLSearchParams(query)
    params.delete('page')
    params.delete('pageSize')
    params.set('format', 'csv')
    window.open(`/api/admin/leads?${params.toString()}`, '_blank', 'noopener')
  }

  const moveLead = async (lead: AdminLead, status: LeadStatus) => {
    if (status === 'site_visit_scheduled') {
      setPendingMove(lead)
      return
    }

    // Move the card immediately so the drop never waits for the network.
    // The server response and the follow-up refresh then reconcile the board.
    const previousStatus = lead.status
    setLeads((current) => current.map((item) => (
      item.id === lead.id ? { ...item, status } : item
    )))

    try {
      const res = await adminFetch(`/api/admin/leads/${lead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      if (!res.ok) {
        // Only roll back if this card has not been moved again meanwhile.
        setLeads((current) => current.map((item) => (
          item.id === lead.id && item.status === status
            ? { ...item, status: previousStatus }
            : item
        )))
        toast.error('Could not move this lead')
        return
      }
      toast.success(`${lead.name} moved to ${status.replace(/_/g, ' ')}`)
      refresh()
    } catch {
      setLeads((current) => current.map((item) => (
        item.id === lead.id && item.status === status
          ? { ...item, status: previousStatus }
          : item
      )))
      toast.error('Could not move this lead')
    }
  }

  const submitPendingMove = async (payload: StatusSubmit): Promise<string | null> => {
    if (!pendingMove) return 'Lead not loaded'
    try {
      const res = await adminFetch(`/api/admin/leads/${pendingMove.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => null) as { error?: string } | null
      if (!res.ok) return data?.error ?? 'Could not update this lead'
      toast.success('Site visit scheduled')
      setPendingMove(null)
      refresh()
      return null
    } catch {
      return 'Could not update this lead'
    }
  }

  const pages = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.max(1, Number(state.page) || 1)

  return (
    <div className="space-y-4">
      <PageHeader
        title="Leads"
        description={`${total} ${total === 1 ? 'lead' : 'leads'} in this view${loading ? ' · refreshing' : ''}`}
        actions={
          <>
            <div className="inline-flex rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-0.5" role="group" aria-label="Lead view mode">
              <button
                type="button"
                aria-pressed={!isBoard}
                onClick={() => setState({ mode: 'list' })}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-xs)] px-2.5 text-xs font-semibold transition-colors duration-150 ${!isBoard ? 'bg-[var(--surface-dark)] text-white' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                List
              </button>
              <button
                type="button"
                aria-pressed={isBoard}
                onClick={() => setState({ mode: 'board' })}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-xs)] px-2.5 text-xs font-semibold transition-colors duration-150 ${isBoard ? 'bg-[var(--surface-dark)] text-white' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                Board
              </button>
            </div>
            <Button className="hidden sm:inline-flex" variant="secondary" size="sm" onClick={() => setShortcutsOpen(true)} aria-label="Keyboard shortcuts">
              <Keyboard className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Shortcuts</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={exportCsv}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Export CSV
            </Button>
          </>
        }
      />

      <LeadFilters
        state={state}
        onPatch={setState}
        searchDraft={searchDraft}
        onSearchDraft={setSearchDraft}
        searchRef={searchRef}
        advisors={advisors}
        counts={counts}
        onClear={() => setState(clearFiltersPatch())}
      />

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-[var(--radius)] border border-[var(--danger)]/30 bg-[var(--danger-light)] px-4 py-3 text-sm font-semibold text-[var(--danger)]">
          <TriangleAlert className="h-4 w-4" aria-hidden="true" />
          {error}
          <Button variant="ghost" size="sm" className="ml-auto" onClick={refresh}>Retry</Button>
        </div>
      )}

      {isBoard ? (
        <LeadBoard leads={leads} onOpen={(lead) => openLead(lead.id)} onMove={(lead, status) => { void moveLead(lead, status) }} />
      ) : (
        <>
          <LeadTable
            leads={leads}
            loading={loading}
            selectedIds={selected}
            onToggleRow={toggleRow}
            onToggleAll={toggleAll}
            onOpen={(lead) => openLead(lead.id)}
            emptyState={
              <EmptyState
                icon={Inbox}
                title={loading ? 'Loading leads' : 'No leads in this view'}
                hint={loading ? 'Fetching the latest records.' : 'Try another saved view, clear the filters, or widen the date range.'}
                action={!loading ? (
                  <Button variant="secondary" size="sm" onClick={() => setState(clearFiltersPatch())}>
                    Clear filters
                  </Button>
                ) : undefined}
              />
            }
          />

          {!loading && total > 0 && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-[var(--text-muted)]">
                Showing {Math.min((page - 1) * pageSize + 1, total)}-{Math.min(page * pageSize, total)} of {total}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={state.pageSize}
                  onChange={(event) => setState({ pageSize: event.target.value, page: '1' })}
                  aria-label="Rows per page"
                  className="min-h-9 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                >
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={String(size)}>{size} per page</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setState({ page: String(Math.max(1, page - 1)) })}
                  disabled={page <= 1}
                  className="min-h-9 rounded-[var(--radius-xs)] border border-[var(--border)] px-3 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="text-xs font-semibold text-[var(--text-muted)]">Page {page} of {pages}</span>
                <button
                  type="button"
                  onClick={() => setState({ page: String(Math.min(pages, page + 1)) })}
                  disabled={page >= pages}
                  className="min-h-9 rounded-[var(--radius-xs)] border border-[var(--border)] px-3 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <BulkActions
        selectedIds={Array.from(selected)}
        advisors={advisors}
        onClear={() => setSelected(new Set())}
        onDone={refresh}
      />

      <LeadDrawer
        leadId={openLeadId}
        open={openLeadId !== null}
        onClose={closeLead}
        advisors={advisors}
        onChanged={refresh}
        onOpenRelated={openLead}
      />

      <StatusDialog
        open={pendingMove !== null}
        onClose={() => setPendingMove(null)}
        title="Schedule site visit"
        description={pendingMove ? `${pendingMove.name} · choose the visit date` : undefined}
        currentStatus="site_visit_scheduled"
        onSubmit={submitPendingMove}
      />

      <Modal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        title="Keyboard shortcuts"
        description="Shortcuts work when you are not typing in a field or dialog."
      >
        <dl className="divide-y divide-[var(--border)]">
          {SHORTCUTS.map((shortcut) => (
            <div key={shortcut.keys} className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-sm text-[var(--text-secondary)]">{shortcut.label}</dt>
              <dd>
                <kbd className="rounded border border-[var(--border)] bg-[var(--surface-raised)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--text-primary)]">
                  {shortcut.keys}
                </kbd>
              </dd>
            </div>
          ))}
        </dl>
      </Modal>
    </div>
  )
}
