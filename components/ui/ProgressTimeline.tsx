import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface TimelineStage {
  id: string
  label: string
  status: 'completed' | 'current' | 'upcoming'
}

export const BUYER_JOURNEY_STAGES = [
  { id: 'profile', label: 'Profile' },
  { id: 'shortlist', label: 'Shortlist' },
  { id: 'advisor', label: 'Advisor' },
  { id: 'verify', label: 'Verify' },
  { id: 'book', label: 'Book' },
  { id: 'loan', label: 'Loan' },
  { id: 'registration', label: 'Registration' },
  { id: 'tracking', label: 'Tracking' },
  { id: 'handover', label: 'Handover' },
] as const

export function ProgressTimeline({
  stages,
  className,
}: {
  stages: TimelineStage[]
  className?: string
}) {
  return (
    <nav aria-label="Buying journey stages" className={cn('w-full overflow-x-auto scrollbar-hide', className)}>
      <ol className="flex min-w-max items-center gap-2 py-2">
        {stages.map((stage, idx) => {
          const isLast = idx === stages.length - 1
          return (
            <li key={stage.id} className="flex items-center gap-2">
              <div
                aria-current={stage.status === 'current' ? 'step' : undefined}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors',
                  stage.status === 'completed' && 'border-[var(--success)]/30 bg-[var(--success-light)] text-[#166534]',
                  stage.status === 'current' && 'border-[var(--primary)] bg-[var(--primary)] text-white shadow-[var(--shadow-sm)]',
                  stage.status === 'upcoming' && 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]',
                )}
              >
                <span
                  className={cn(
                    'flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-extrabold',
                    stage.status === 'completed' && 'bg-[var(--success)] text-white',
                    stage.status === 'current' && 'bg-white/20 text-white',
                    stage.status === 'upcoming' && 'bg-[var(--surface-raised)] text-[var(--text-muted)]',
                  )}
                >
                  {stage.status === 'completed' ? (
                    <Check className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    idx + 1
                  )}
                </span>
                <span>{stage.label}</span>
              </div>
              {!isLast && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'h-px w-4 shrink-0',
                    stage.status === 'completed' ? 'bg-[var(--success)]/50' : 'bg-[var(--border-strong)]',
                  )}
                />
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export default ProgressTimeline
