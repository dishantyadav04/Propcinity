import { cn } from '@/lib/utils'

export interface StatProps {
  label: string
  value: string | number
  subtext?: string
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'danger'
  className?: string
}

const VALUE_TONE = {
  default: 'text-[var(--text-primary)]',
  primary: 'text-[var(--primary)]',
  success: 'text-[var(--success)]',
  warning: 'text-[var(--warning)]',
  danger: 'text-[var(--danger)]',
}

export function Stat({ label, value, subtext, tone = 'default', className }: StatProps) {
  return (
    <div
      className={cn(
        'rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-sm)]',
        className,
      )}
    >
      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        {label}
      </p>
      <p
        className={cn('mt-1.5 text-2xl font-extrabold leading-tight sm:text-3xl', VALUE_TONE[tone])}
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {value}
      </p>
      {subtext && (
        <p className="mt-1 text-xs text-[var(--text-secondary)]">{subtext}</p>
      )}
    </div>
  )
}

export default Stat
