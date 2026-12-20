'use client'

import { X } from 'lucide-react'

export default function BulkBar({
  count,
  onClear,
  children,
}: {
  count: number
  onClear: () => void
  children: React.ReactNode
}) {
  if (count === 0) return null

  return (
    <div
      role="region"
      aria-label="Bulk actions"
      className="sticky bottom-4 z-30 mt-4 flex flex-wrap items-center gap-2 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-3 shadow-[var(--shadow-lg)]"
    >
      <p className="text-sm font-semibold text-[var(--text-primary)]" aria-live="polite">
        <span className="font-mono font-bold">{count}</span> selected
      </p>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      <button
        type="button"
        onClick={onClear}
        className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-[var(--radius-xs)] px-2 text-xs font-semibold text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
        Clear
      </button>
    </div>
  )
}
