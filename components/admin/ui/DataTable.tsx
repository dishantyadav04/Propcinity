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
          <div key={index} className="h-16 animate-pulse rounded-[var(--radius)] bg-[var(--surface-raised)]" />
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
                    className="h-4 w-4 accent-[var(--primary)]"
                  />
                </th>
              )}
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={cn(
                    'px-4 py-3 text-[10px] font-black uppercase tracking-widest text-[var(--text-muted)]',
                    column.className,
                  )}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {rows.map((row) => {
              const id = getRowId(row)
              return (
                <tr
                  key={id}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(
                    'transition-colors hover:bg-[var(--surface-raised)]/60',
                    onRowClick && 'cursor-pointer',
                  )}
                >
                  {selectable && (
                    <td className="px-4 py-3" onClick={(event) => event.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${id}`}
                        checked={selected.has(id)}
                        onChange={() => onToggleRow?.(id)}
                        className="h-4 w-4 accent-[var(--primary)]"
                      />
                    </td>
                  )}
                  {columns.map((column) => (
                    <td key={column.key} className={cn('px-4 py-3 text-sm', column.className)}>
                      {column.render(row)}
                    </td>
                  ))}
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
              <div key={id} className={cn(onRowClick && 'cursor-pointer')} onClick={onRowClick ? () => onRowClick(row) : undefined}>
                {selectable && (
                  <div className="flex justify-end px-4 pt-3" onClick={(event) => event.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Select ${id}`}
                      checked={selected.has(id)}
                      onChange={() => onToggleRow?.(id)}
                      className="h-4 w-4 accent-[var(--primary)]"
                    />
                  </div>
                )}
                {renderCard(row)}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
