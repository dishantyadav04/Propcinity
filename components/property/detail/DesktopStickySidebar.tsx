'use client'

import {
  Bookmark,
  Check,
  Lock,
  MessageSquareText,
  Scale,
  Share2,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react'
import type { Project } from '@/types/project'
import { formatINR } from '@/lib/finance-calculations'
import { GUEST_LIMITS } from '@/lib/guest-config'
import ConsultationCTA from '@/components/conversion/ConsultationCTA'
import { formatReraStatus, possessionLabel } from './project-detail-utils'

interface DesktopStickySidebarProps {
  project: Project
  minPrice: number
  maxPrice: number
  configSummary: string
  isGuest: boolean
  addedToDashboard: boolean
  isComparing: boolean
  onOpenAI: () => void
  onAddToDashboard: () => void
  onToggleCompare: () => void
  onShare: () => void
}

export function DesktopStickySidebar({
  project,
  minPrice,
  maxPrice,
  configSummary,
  isGuest,
  addedToDashboard,
  isComparing,
  onOpenAI,
  onAddToDashboard,
  onToggleCompare,
  onShare,
}: DesktopStickySidebarProps) {
  return (
    <div className="hidden lg:block lg:col-span-1">
      <div className="lg:sticky lg:top-32 space-y-4">
        <div className="rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-[var(--shadow)]">
          <div className="mb-4">
            <p className="mb-1 text-xs font-medium text-[var(--text-muted)]">Starting price</p>
            <p
              className="text-2xl font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {formatINR(minPrice)}
            </p>
            {maxPrice > minPrice && (
              <p className="text-xs text-[var(--text-muted)]">up to {formatINR(maxPrice)}</p>
            )}
          </div>

          <div className="mb-4 flex items-center gap-2 rounded-[var(--radius-xs)] border border-[var(--success)]/25 bg-[var(--success-light)] p-3">
            <ShieldCheck
              className="h-4 w-4 flex-shrink-0 text-[var(--success)]"
              aria-hidden="true"
            />
            <p className="text-xs font-semibold text-[var(--success)]">
              Zero brokerage, direct builder pricing
            </p>
          </div>

          <ConsultationCTA
            project={project}
            variant="primary"
            triggerSource="project_detail_sidebar"
          />

          <button
            type="button"
            onClick={onOpenAI}
            className="mt-3 flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
          >
            <MessageSquareText className="h-4 w-4" aria-hidden="true" />
            Ask AI about this project
            {isGuest && GUEST_LIMITS.project.aiLocked && (
              <Lock className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="mb-3 text-xs font-semibold text-[var(--text-secondary)]">Quick facts</p>
          <div className="space-y-2">
            {[
              { label: 'Config', value: configSummary },
              { label: 'Possession', value: possessionLabel(project.possessionDate) },
              { label: 'RERA Status', value: formatReraStatus(project.reraStatus) },
              {
                label: 'Litigation',
                value: project.litigation ? (
                  <span className="inline-flex items-center gap-1">
                    <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" /> Yes
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" /> No
                  </span>
                ),
              },
            ].map((f) => (
              <div key={f.label} className="flex items-center justify-between">
                <span className="text-xs text-[var(--text-muted)]">{f.label}</span>
                <span className="text-xs font-bold text-[var(--text-primary)]">{f.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur()
                onAddToDashboard()
              }}
              aria-pressed={addedToDashboard}
              className={`flex-1 min-h-11 flex items-center justify-center gap-2 py-2.5 border rounded-[var(--radius-xs)] text-sm font-semibold transition-colors ${
                addedToDashboard
                  ? 'bg-[var(--primary-light)] border-[var(--primary-strong)]/40 text-[var(--primary-strong)]'
                  : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] [@media(hover:hover)]:hover:border-[var(--primary-strong)] [@media(hover:hover)]:hover:text-[var(--primary-strong)]'
              }`}
            >
              <Bookmark
                className={`w-4 h-4 ${addedToDashboard ? 'fill-current' : ''}`}
                aria-hidden="true"
              />
              <span>{addedToDashboard ? 'Shortlisted' : 'Shortlist'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleCompare}
              aria-pressed={isComparing}
              className={`flex-1 min-h-11 flex items-center justify-center gap-2 py-2.5 border rounded-[var(--radius-xs)] text-sm font-semibold transition-colors ${
                isComparing
                  ? 'bg-[var(--primary-light)] border-[var(--primary-strong)]/40 text-[var(--primary-strong)]'
                  : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]'
              }`}
            >
              <Scale className="w-4 h-4" aria-hidden="true" />
              <span>{isComparing ? 'In compare' : 'Compare'}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onShare}
            className="w-full min-h-10 flex items-center justify-center gap-2 py-2 border border-[var(--border)] rounded-[var(--radius-xs)] text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" /> Share project link
          </button>
        </div>
      </div>
    </div>
  )
}
