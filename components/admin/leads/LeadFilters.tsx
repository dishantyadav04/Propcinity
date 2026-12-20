'use client'

import FilterBar from '@/components/admin/ui/FilterBar'
import type { ActiveFilter } from '@/components/admin/ui/FilterBar'
import {
  FOLLOW_UP_OPTIONS,
  INTENT_OPTIONS,
  LEAD_SORT_OPTIONS,
  LEAD_STATUS_OPTIONS,
  humanizeStatus,
} from '@/lib/lead-format'
import {
  LEAD_VIEWS,
  viewCount,
  viewPatch,
  type LeadUrlState,
  type LeadViewId,
} from '@/lib/lead-views'
import { STALE_AFTER_DAYS } from '@/lib/lead-filters'
import type { Advisor, LeadCounts } from '@/types/admin-lead'
import type { RefObject } from 'react'

const SELECT_CLASS = 'min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] sm:min-h-9 sm:w-auto'

export default function LeadFilters({
  state,
  onPatch,
  searchDraft,
  onSearchDraft,
  searchRef,
  advisors,
  counts,
  onClear,
}: {
  state: LeadUrlState
  onPatch: (patch: Partial<LeadUrlState>) => void
  searchDraft: string
  onSearchDraft: (value: string) => void
  searchRef: RefObject<HTMLInputElement | null>
  advisors: Advisor[]
  counts: LeadCounts | null
  onClear: () => void
}) {
  const remove = (patch: Partial<LeadUrlState>) => {
    onPatch({ ...patch, view: 'custom', page: '1' })
  }

  const activeFilters: ActiveFilter[] = []
  if (state.status) {
    activeFilters.push({
      key: 'status',
      label: `Status: ${humanizeStatus(state.status)}`,
      onRemove: () => remove({ status: '' }),
    })
  }
  if (state.intent) {
    activeFilters.push({
      key: 'intent',
      label: `Intent: ${state.intent}`,
      onRemove: () => remove({ intent: '' }),
    })
  }
  if (state.assigned) {
    const name = state.assigned === 'unassigned'
      ? 'Unassigned'
      : advisors.find((advisor) => advisor.id === state.assigned)?.name ?? 'Advisor'
    activeFilters.push({
      key: 'assigned',
      label: `Advisor: ${name}`,
      onRemove: () => remove({ assigned: '' }),
    })
  }
  if (state.followUp) {
    const option = FOLLOW_UP_OPTIONS.find((item) => item.value === state.followUp)
    activeFilters.push({
      key: 'followUp',
      label: option ? option.label : 'Follow-up',
      onRemove: () => remove({ followUp: '' }),
    })
  }
  if (state.journey) {
    activeFilters.push({
      key: 'journey',
      label: state.journey === 'onboarding' ? 'Cold pool' : 'Consultations',
      onRemove: () => remove({ journey: '' }),
    })
  }
  if (state.uncontacted === '1') {
    activeFilters.push({
      key: 'uncontacted',
      label: 'Never contacted',
      onRemove: () => remove({ uncontacted: '' }),
    })
  }
  if (state.stale === '1') {
    activeFilters.push({
      key: 'stale',
      label: `No contact in ${STALE_AFTER_DAYS} days`,
      onRemove: () => remove({ stale: '' }),
    })
  }

  return (
    <div className="space-y-3">
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Saved views">
        {LEAD_VIEWS.map((view) => {
          const active = state.view === view.id
          const count = viewCount(view.id as LeadViewId, counts)
          return (
            <button
              key={view.id}
              type="button"
              aria-pressed={active}
              onClick={() => onPatch(viewPatch(view.id))}
              className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[var(--radius-xs)] border px-3 text-xs font-semibold transition-colors duration-150 ${
                active
                  ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
              }`}
            >
              {view.label}
              {typeof count === 'number' && (
                <span className={`rounded-[var(--radius-xs)] px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${active ? 'bg-white/20 text-white' : 'bg-[var(--surface-raised)] text-[var(--text-secondary)]'}`}>
                  {count > 999 ? '999+' : count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <FilterBar
        search={searchDraft}
        onSearchChange={onSearchDraft}
        searchPlaceholder="Search name, phone, email or booking ref…"
        inputRef={searchRef}
        filters={activeFilters}
        onClear={onClear}
        sort={state.sort}
        sortOptions={LEAD_SORT_OPTIONS}
        onSortChange={(value) => onPatch({ sort: value, view: 'custom', page: '1' })}
      >
        <select
          value={state.intent}
          onChange={(event) => onPatch({ intent: event.target.value, view: 'custom', page: '1' })}
          aria-label="Filter by intent"
          className={SELECT_CLASS}
        >
          {INTENT_OPTIONS.map((option) => (
            <option key={option.value || 'all'} value={option.value}>{option.label}</option>
          ))}
        </select>

        <select
          value={state.status}
          onChange={(event) => onPatch({ status: event.target.value, view: 'custom', page: '1' })}
          aria-label="Filter by status"
          className={SELECT_CLASS}
        >
          <option value="">All statuses</option>
          {LEAD_STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>

        <select
          value={state.assigned}
          onChange={(event) => onPatch({ assigned: event.target.value, view: 'custom', page: '1' })}
          aria-label="Filter by advisor"
          className={SELECT_CLASS}
        >
          <option value="">Any advisor</option>
          <option value="unassigned">Unassigned</option>
          {advisors.filter((advisor) => advisor.is_active).map((advisor) => (
            <option key={advisor.id} value={advisor.id}>{advisor.name}</option>
          ))}
        </select>

        <select
          value={state.followUp}
          onChange={(event) => onPatch({ followUp: event.target.value, view: 'custom', page: '1' })}
          aria-label="Filter by follow-up"
          className={SELECT_CLASS}
        >
          {FOLLOW_UP_OPTIONS.map((option) => (
            <option key={option.value || 'any'} value={option.value}>{option.label}</option>
          ))}
        </select>
      </FilterBar>
    </div>
  )
}
