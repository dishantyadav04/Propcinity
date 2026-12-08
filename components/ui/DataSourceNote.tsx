import { AlertTriangle, Info } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface DataSourceNoteProps {
  source: string
  updatedAt: string
  stale?: boolean
  className?: string
}

export function formatSourceDate(value: string): string {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

/**
 * Mandatory data provenance caption for every locality indicator and benchmark.
 */
export function DataSourceNote({
  source,
  updatedAt,
  stale = false,
  className,
}: DataSourceNoteProps) {
  const formatted = formatSourceDate(updatedAt)
  return (
    <div className={cn('flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]', className)}>
      <span className="inline-flex items-center gap-1.5">
        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          Source: {source}, updated {formatted}
        </span>
      </span>
      {stale && (
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--warning)]/30 bg-[var(--warning-light)] px-2 py-0.5 text-[11px] font-bold text-[#92400E]">
          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          Stale data
        </span>
      )}
    </div>
  )
}

export default DataSourceNote
