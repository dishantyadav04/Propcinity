import { cn } from '@/lib/utils'

export interface ScoreRingProps {
  score: number
  label?: string
  cappedAt?: number | null
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const SIZE_CONFIG = {
  sm: { box: 'h-14 w-14', text: 'text-base', sub: 'text-[10px]', stroke: 7 },
  md: { box: 'h-20 w-20', text: 'text-2xl', sub: 'text-[11px]', stroke: 8 },
  lg: { box: 'h-24 w-24', text: 'text-3xl', sub: 'text-xs', stroke: 8 },
}

export function ScoreRing({
  score,
  label = 'Score',
  cappedAt = null,
  size = 'md',
  className,
}: ScoreRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)))
  const radius = 42
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference * (1 - clamped / 100)
  const cfg = SIZE_CONFIG[size]

  const strokeClass =
    cappedAt != null || clamped < 60
      ? 'text-[var(--danger)]'
      : clamped >= 75
        ? 'text-[var(--success)]'
        : 'text-[var(--warning)]'

  return (
    <div className={cn('inline-flex flex-col items-center gap-1', className)}>
      <div className={cn('relative inline-flex items-center justify-center', cfg.box)}>
        <svg
          className={cn('-rotate-90', cfg.box)}
          viewBox="0 0 100 100"
          role="img"
          aria-label={`${label} ${clamped} out of 100${cappedAt != null ? `, capped at ${cappedAt} due to risk flag` : ''}`}
        >
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={cfg.stroke}
            className="text-[var(--surface-raised)]"
          />
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={cfg.stroke}
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            className={strokeClass}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={cn('font-extrabold leading-none text-[var(--text-primary)]', cfg.text)}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {clamped}
          </span>
          <span className={cn('font-semibold text-[var(--text-muted)]', cfg.sub)}>/100</span>
        </div>
      </div>
      {cappedAt != null && (
        <span className="rounded-full bg-[var(--danger-light)] px-2 py-0.5 text-[11px] font-bold text-[var(--danger)]">
          Capped at {cappedAt}
        </span>
      )}
    </div>
  )
}

export default ScoreRing
