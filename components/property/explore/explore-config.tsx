'use client'

import { useEffect, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Ruler,
  Star,
  X,
  type LucideIcon,
} from 'lucide-react'

export type SortOption =
  | 'relevance'
  | 'price_asc'
  | 'price_desc'
  | 'ppsf_asc'
  | 'ppsf_desc'
  | 'possession_asc'
  | 'newest' // key kept for old URLs; it means "latest possession"

export type ViewMode = 'grid' | 'list'

export const PROJECT_PAGE_SIZE = 12

export const SORT_OPTIONS: { value: SortOption; label: string; icon: LucideIcon }[] = [
  { value: 'relevance', label: 'Recommended for you', icon: Star },
  { value: 'price_asc', label: 'Price: Low → High', icon: ArrowUp },
  { value: 'price_desc', label: 'Price: High → Low', icon: ArrowDown },
  { value: 'ppsf_asc', label: 'Price per sq ft: Low → High', icon: Ruler },
  { value: 'ppsf_desc', label: 'Price per sq ft: High → Low', icon: Ruler },
  { value: 'possession_asc', label: 'Possession: Earliest first', icon: CalendarClock },
  { value: 'newest', label: 'Possession: Latest first', icon: CalendarClock },
]

export const TYPE_LABELS: Record<string, string> = {
  apartment: 'Apartment',
  villa: 'Villa',
  plot: 'Plot',
}

export const BUDGET_LABELS: Record<string, string> = {
  'under-50': 'Under ₹50L',
  '50-1cr': '₹50L–1Cr',
  '1cr-2cr': '₹1Cr–2Cr',
  '2cr-plus': '₹2Cr+',
}

export const STATUS_LABELS: Record<string, string> = {
  pre_launch: 'Pre-Launch',
  new_launch: 'New Launch',
  under_construction: 'Under Construction',
  ready_to_move: 'Ready to Move',
}

export function useDebouncedValue<T>(value: T, delayMs: number) {
  const [debouncedValue, setDebouncedValue] = useState(value)

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedValue(value), delayMs)
    return () => window.clearTimeout(timeout)
  }, [value, delayMs])

  return debouncedValue
}

export function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] py-1 pl-2.5 pr-1 text-xs font-semibold text-[var(--text-primary)]">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove filter: ${label}`}
        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </span>
  )
}
