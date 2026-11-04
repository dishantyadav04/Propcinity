'use client'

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
            className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] py-2.5 pl-9 pr-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-none"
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

        {sortOptions && onSortChange && (
          <select
            value={sort}
            onChange={(event) => onSortChange(event.target.value)}
            aria-label="Sort"
            className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--primary)] focus:outline-none"
          >
            {sortOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        )}

        {children}
      </div>

      {(filters.length > 0 || hasFilters) && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-[var(--text-muted)]">
            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
            Filters
          </span>
          {filters.map((filter) => (
            <button
              key={filter.key}
              type="button"
              onClick={filter.onRemove}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-raised)] px-2.5 text-xs font-bold text-[var(--text-secondary)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
            >
              {filter.label}
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          ))}
          {hasFilters && onClear && (
            <button
              type="button"
              onClick={onClear}
              className="min-h-8 rounded-full px-2.5 text-xs font-bold text-[var(--primary)] hover:underline"
            >
              Clear all
            </button>
          )}
        </div>
      )}
    </div>
  )
}
