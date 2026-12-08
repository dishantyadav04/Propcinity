'use client'

import { ArrowLeft } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface StepperProps {
  currentStep: number
  totalSteps: number
  title: string
  subtitle?: string
  onBack?: () => void
  onSkip?: () => void
  skipLabel?: string
  children: React.ReactNode
  footer?: React.ReactNode
  className?: string
}

export function Stepper({
  currentStep,
  totalSteps,
  title,
  subtitle,
  onBack,
  onSkip,
  skipLabel = 'Skip for now',
  children,
  footer,
  className,
}: StepperProps) {
  const pct = Math.max(0, Math.min(100, (currentStep / Math.max(1, totalSteps)) * 100))

  return (
    <div className={cn('mx-auto flex min-h-dvh w-full max-w-xl flex-col bg-[var(--background)] px-4 sm:px-6', className)}>
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 bg-[var(--background)]/95 py-4 backdrop-blur-sm">
        <button
          type="button"
          onClick={onBack}
          disabled={!onBack}
          aria-label="Go to previous step"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] disabled:pointer-events-none disabled:opacity-0"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex flex-1 flex-col items-center gap-1.5 px-2">
          <div
            className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-raised)]"
            role="progressbar"
            aria-valuenow={currentStep}
            aria-valuemin={1}
            aria-valuemax={totalSteps}
            aria-label={`Step ${currentStep} of ${totalSteps}`}
          >
            <div
              className="h-full rounded-full bg-[var(--primary)] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-xs font-semibold text-[var(--text-muted)]">
            Step {currentStep} of {totalSteps}
          </span>
        </div>

        {onSkip ? (
          <button
            type="button"
            onClick={onSkip}
            className="min-h-11 shrink-0 px-2 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
          >
            {skipLabel}
          </button>
        ) : (
          <div className="w-11 shrink-0" aria-hidden="true" />
        )}
      </header>

      <div className="flex flex-1 flex-col py-6">
        <h1
          className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {title}
        </h1>
        {subtitle && (
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            {subtitle}
          </p>
        )}
        <div className="mt-8 flex-1">{children}</div>
      </div>

      {footer && (
        <div className="sticky bottom-0 z-20 border-t border-[var(--border)] bg-[var(--background)]/95 py-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] backdrop-blur-sm">
          {footer}
        </div>
      )}
    </div>
  )
}

export default Stepper
