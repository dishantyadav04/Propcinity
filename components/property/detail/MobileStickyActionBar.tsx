'use client'

import { MessageSquareText, Scale } from 'lucide-react'

interface MobileStickyActionBarProps {
  projectName: string
  isComparing: boolean
  onOpenQualification: () => void
  onOpenAI: () => void
  onToggleCompare: () => void
}

export function MobileStickyActionBar({
  projectName,
  isComparing,
  onOpenQualification,
  onOpenAI,
  onToggleCompare,
}: MobileStickyActionBarProps) {
  return (
    <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] shadow-[var(--shadow-lg)]">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenQualification}
          className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 text-sm font-semibold text-white shadow-[var(--shadow-primary)] transition-colors hover:bg-[var(--primary-hover)]"
        >
          <span>Talk to Advisor</span>
        </button>
        <button
          type="button"
          onClick={onOpenAI}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-strong)]"
        >
          <MessageSquareText
            className="h-4 w-4 text-[var(--primary-strong)]"
            aria-hidden="true"
          />
          <span>Ask AI</span>
        </button>
        <button
          type="button"
          onClick={onToggleCompare}
          aria-pressed={isComparing}
          aria-label={
            isComparing
              ? `Remove ${projectName} from compare`
              : `Add ${projectName} to compare`
          }
          className={`flex min-h-11 items-center justify-center gap-1 rounded-[var(--radius-xs)] border px-3 text-xs font-semibold transition-colors ${
            isComparing
              ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
              : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)]'
          }`}
        >
          <Scale className="h-4 w-4" aria-hidden="true" />
          <span className="hidden xs:inline">{isComparing ? 'Added' : 'Compare'}</span>
        </button>
      </div>
    </div>
  )
}
