import { cn } from '@/lib/utils'

type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger'

const TONES: Record<BadgeTone, string> = {
  neutral:
    'border-[var(--border-strong)] bg-[var(--surface-raised)] text-[var(--text-secondary)]',
  primary:
    'border-[var(--primary-strong)]/25 bg-[var(--primary-light)] text-[var(--primary-strong)]',
  success:
    'border-[var(--success)]/30 bg-[var(--success-light)] text-[var(--success)]',
  warning:
    'border-[var(--warning)]/30 bg-[var(--warning-light)] text-[var(--warning)]',
  danger:
    'border-[var(--danger)]/30 bg-[var(--danger-light)] text-[var(--danger)]',
}

/**
 * Architectural status tag. Always pair colour with a word or icon — colour alone
 * is never the sole signal (RERA status, budget fit, match tier).
 */
export default function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: BadgeTone
  className?: string
  children: React.ReactNode
}) {
  return (
    <span
      className={cn(
        'inline-flex min-h-6 items-center gap-1.5 rounded-[var(--radius-xs)] border px-2.5 py-0.5 text-xs font-semibold',
        TONES[tone],
        className
      )}
    >
      {children}
    </span>
  )
}
