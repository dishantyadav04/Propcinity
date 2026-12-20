'use client'

import { cn } from '@/lib/utils'

export type Column<T> = {
  key: string
  header: string
  className?: string
  render: (row: T) => React.ReactNode
}

export default function DataTable<T>({
  columns,
  rows,
  getRowId,
  renderCard,
  selectable = false,
  selectedIds,
  onToggleRow,
  onToggleAll,
  onRowClick,
  loading = false,
  skeletonRows = 5,
  emptyState,
  className,
}: {
  columns: Column<T>[]
  rows: T[]
  getRowId: (row: T) => string
  renderCard?: (row: T) => React.ReactNode
  selectable?: boolean
  selectedIds?: Set<string>
  onToggleRow?: (id: string) => void
  onToggleAll?: (checked: boolean) => void
  onRowClick?: (row: T) => void
  loading?: boolean
  skeletonRows?: number
  emptyState?: React.ReactNode
  className?: string
}) {
  const selected = selectedIds ?? new Set<string>()
  const allSelected = rows.length > 0 && rows.every((row) => selected.has(getRowId(row)))

  if (loading) {
    return (
      <div className="space-y-2" aria-busy="true" aria-live="polite">
        {Array.from({ length: skeletonRows }).map((_, index) => (
          <div key={index} className="shimmer h-16 rounded-[var(--radius)]" />
        ))}
      </div>
    )
  }

  if (rows.length === 0) {
    return <>{emptyState}</>
  }

  return (
    <div className={cn('overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]', className)}>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left">
          <thead className="sticky top-0 z-10 bg-[var(--surface-raised)]">
            <tr className="border-b border-[var(--border)]">
              {selectable && (
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all rows"
                    checked={allSelected}
                    onChange={(event) => onToggleAll?.(event.target.checked)}
                    className="h-4 w-4 accent-[var(--primary-strong)]"
                  />
                </th>
              )}
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={cn(
                    'px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]',
                    column.className,
                  )}
                >
                  {column.header}
                </th>
              ))}
              {onRowClick && (
                <th className="w-20 px-4 py-3 text-right text-xs font-semibold text-[var(--text-secondary)]">
                  <span className="sr-only">Action</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {rows.map((row) => {
              const id = getRowId(row)
              return (
                <tr
                  key={id}
                  className="transition-colors duration-150 hover:bg-[var(--surface-raised)]/60"
                >
                  {selectable && (
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${id}`}
                        checked={selected.has(id)}
                        onChange={() => onToggleRow?.(id)}
                        className="h-4 w-4 accent-[var(--primary-strong)]"
                      />
                    </td>
                  )}
                  {columns.map((column) => (
                    <td key={column.key} className={cn('px-4 py-3 text-sm', column.className)}>
                      {column.render(row)}
                    </td>
                  ))}
                  {onRowClick && (
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onRowClick(row)}
                        className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
                      >
                        Open
                      </button>
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {renderCard && (
        <div className="divide-y divide-[var(--border)] md:hidden">
          {rows.map((row) => {
            const id = getRowId(row)
            return (
              <div key={id} className="relative">
                {onRowClick && (
                  <button
                    type="button"
                    aria-label="Open record"
                    onClick={() => onRowClick(row)}
                    className="absolute inset-0 z-0"
                  />
                )}
                {selectable && (
                  <div className="relative z-10 flex justify-end px-4 pt-3">
                    <input
                      type="checkbox"
                      aria-label={`Select ${id}`}
                      checked={selected.has(id)}
                      onChange={() => onToggleRow?.(id)}
                      className="h-4 w-4 accent-[var(--primary-strong)]"
                    />
                  </div>
                )}
                <div className="pointer-events-none relative z-10 [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
                  {renderCard(row)}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
