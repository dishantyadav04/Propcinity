import { cn } from '@/lib/utils'

export type ChipTone = 'neutral' | 'selected' | 'fit' | 'watchout' | 'danger'

const TONE_CLASSES: Record<ChipTone, string> = {
  neutral: 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-primary)]',
  selected: 'border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary)]',
  fit: 'border-[var(--success)]/25 bg-[var(--success-light)] text-[#166534]',
  watchout: 'border-[var(--warning)]/30 bg-[var(--warning-light)] text-[#92400E]',
  danger: 'border-[var(--danger)]/30 bg-[var(--danger-light)] text-[#991B1B]',
}

export interface ChipProps {
  children: React.ReactNode
  tone?: ChipTone
  icon?: React.ReactNode
  selected?: boolean
  onClick?: () => void
  className?: string
  disabled?: boolean
}

export function Chip({
  children,
  tone = 'neutral',
  icon,
  selected,
  onClick,
  className,
  disabled,
}: ChipProps) {
  const effectiveTone = selected ? 'selected' : tone
  const baseClass = cn(
    'inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border px-3 py-1.5 text-xs font-semibold leading-tight transition-colors',
    TONE_CLASSES[effectiveTone],
    onClick && 'min-h-10 cursor-pointer hover:border-[var(--primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-50',
    className,
  )

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={selected}
        className={baseClass}
      >
        {icon}
        <span>{children}</span>
      </button>
    )
  }

  return (
    <span className={baseClass}>
      {icon}
      <span>{children}</span>
    </span>
  )
}

export default Chip
