'use client'

import { useState } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'

export type ActiveFilter = {
  key: string
  label: string
  onRemove: () => void
}

export default function FilterBar({
  search,
  onSearchChange,
  searchPlaceholder = 'Search...',
  filters = [],
  onClear,
  sort,
  sortOptions,
  onSortChange,
  children,
  inputRef,
}: {
  search: string
  onSearchChange: (value: string) => void
  searchPlaceholder?: string
  filters?: ActiveFilter[]
  onClear?: () => void
  sort?: string
  sortOptions?: { value: string; label: string }[]
  onSortChange?: (value: string) => void
  children?: React.ReactNode
  inputRef?: React.RefObject<HTMLInputElement | null>
}) {
  const hasFilters = search.length > 0 || filters.length > 0
  const [sheetOpen, setSheetOpen] = useState(false)

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            ref={inputRef}
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label="Search"
            className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] py-2.5 pl-9 pr-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:border-[var(--primary-strong)] focus-visible:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-raised)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-label="Open filters"
          className="relative inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--text-primary)] sm:hidden"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          Filters
          {filters.length > 0 && (
            <span className="rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-1.5 font-mono text-xs font-bold text-white">{filters.length}</span>
          )}
        </button>

        {sheetOpen && (
          <button
            type="button"
            aria-label="Close filters"
            className="fixed inset-0 z-40 bg-black/45 sm:hidden"
            onClick={() => setSheetOpen(false)}
          />
        )}

        {/* One copy of the controls: bottom sheet on mobile, inline row on desktop (display: contents) */}
        <div
          className={`${
            sheetOpen
              ? 'fixed inset-x-0 bottom-0 z-50 grid max-h-[80dvh] grid-cols-2 gap-3 overflow-y-auto rounded-t-[var(--radius)] border-t border-[var(--border-strong)] bg-[var(--surface)] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]'
              : 'hidden'
          } sm:contents`}
          role={sheetOpen ? 'dialog' : undefined}
          aria-label="Filters"
        >
          <div className="col-span-2 flex items-center justify-between sm:hidden">
            <p className="text-sm font-bold text-[var(--text-primary)]">Filters</p>
            <button type="button" onClick={() => setSheetOpen(false)} aria-label="Close filters" className="rounded p-2 text-[var(--text-muted)]">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {sortOptions && onSortChange && (
            <select
              value={sort}
              onChange={(event) => onSortChange(event.target.value)}
              aria-label="Sort"
              className="col-span-2 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none sm:col-span-1 sm:min-h-0 sm:w-auto sm:py-2.5"
            >
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          )}

          {children}

          <button
            type="button"
            onClick={() => setSheetOpen(false)}
            className="col-span-2 min-h-11 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] text-sm font-semibold text-white sm:hidden"
          >
            Show results
          </button>
        </div>
      </div>

      {(filters.length > 0 || hasFilters) && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]">
            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
            Active filters
          </span>
          {filters.map((filter) => (
            <button
              key={filter.key}
              type="button"
              onClick={filter.onRemove}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface-raised)] px-2.5 text-xs font-semibold text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
            >
              {filter.label}
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          ))}
          {hasFilters && onClear && (
            <button
              type="button"
              onClick={onClear}
              className="min-h-8 rounded-[var(--radius-xs)] px-2.5 text-xs font-semibold text-[var(--primary-strong)] hover:underline"
            >
              Clear all
            </button>
          )}
        </div>
      )}
    </div>
  )
}
