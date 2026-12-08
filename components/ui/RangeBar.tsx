import { cn } from '@/lib/utils'

export interface RangeBarProps {
  title?: string
  lowLabel: string
  baseLabel: string
  highLabel: string
  assumptions?: string
  className?: string
}

/**
 * Low / Base / High comparative outlook range bar with explicit assumptions.
 * Future values are always ranges, never promises or guaranteed returns.
 */
export function RangeBar({
  title,
  lowLabel,
  baseLabel,
  highLabel,
  assumptions,
  className,
}: RangeBarProps) {
  return (
    <div className={cn('space-y-3', className)}>
      {title && (
        <p className="text-sm font-bold text-[var(--text-primary)]">{title}</p>
      )}
      <div className="space-y-2.5">
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-raised)]">
          <div className="w-1/3 bg-[#D4D2CC]" />
          <div className="w-1/3 bg-[var(--primary)]" />
          <div className="w-1/3 bg-[var(--success)]/70" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <span className="block text-xs font-medium text-[var(--text-muted)]">Low</span>
            <span
              className="text-base font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {lowLabel}
            </span>
          </div>
          <div className="text-center">
            <span className="block text-xs font-bold text-[var(--primary)]">Base</span>
            <span
              className="text-base font-extrabold text-[var(--primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {baseLabel}
            </span>
          </div>
          <div className="text-right">
            <span className="block text-xs font-medium text-[var(--text-muted)]">High</span>
            <span
              className="text-base font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {highLabel}
            </span>
          </div>
        </div>
      </div>
      {assumptions && (
        <p className="text-xs leading-relaxed text-[var(--text-muted)]">
          <span className="font-semibold text-[var(--text-secondary)]">Assumptions: </span>
          {assumptions}
        </p>
      )}
    </div>
  )
}

export default RangeBar
