'use client'

import type React from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Bookmark, Building2, MapPin, ShieldCheck } from 'lucide-react'
import type { Project } from '@/types/project'
import type { PropertyScoreBreakdown } from '@/lib/property-score'
import { formatINR } from '@/lib/finance-calculations'
import PickScoreBadge from '@/components/property/PickScoreBadge'

interface ExploreListViewProps {
  projects: Project[]
  scoreMap: Map<string, number>
  breakdownMap: Map<string, PropertyScoreBreakdown>
  isShortlisted: (id: string) => boolean
  onToggleShortlist: (projectId: string, e: React.MouseEvent<HTMLButtonElement>) => void
}

export function ExploreListView({
  projects,
  scoreMap,
  breakdownMap,
  isShortlisted,
  onToggleShortlist,
}: ExploreListViewProps) {
  return (
    <div className="space-y-3">
      {projects.map((project) => {
        const minPrice = project.unitConfigs?.length
          ? Math.min(...project.unitConfigs.map((u) => u.price))
          : 0
        const configs = Array.from(
          new Set((project.unitConfigs || []).map((u) => u.type || 'Unit')),
        )
        return (
          <div
            key={project.id}
            className="relative bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius)] shadow-[var(--shadow-sm)] hover:shadow-[var(--shadow)] transition-shadow"
          >
            <Link href={`/projects/${project.slug}`} className="flex gap-4 p-4 pr-28">
              <div className="w-24 h-24 sm:w-32 sm:h-24 flex-shrink-0 rounded-[var(--radius-xs)] overflow-hidden bg-[var(--surface-raised)]">
                {project.images?.[0] ? (
                  <div className="relative w-24 h-24 sm:w-32 sm:h-24">
                    <Image
                      src={project.images[0]}
                      alt={project.name}
                      fill
                      loading="lazy"
                      decoding="async"
                      className="object-cover"
                      sizes="128px"
                    />
                  </div>
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Building2 className="w-6 h-6 text-[var(--text-muted)]" />
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3
                      className="font-bold text-[var(--text-primary)] line-clamp-1"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {project.name}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                      {project.location}, {project.city}
                    </p>
                  </div>
                  {scoreMap.has(project.id) && (
                    <PickScoreBadge
                      score={scoreMap.get(project.id)!}
                      breakdown={breakdownMap.get(project.id)}
                    />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className="text-lg font-bold text-[var(--text-primary)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {formatINR(minPrice)}
                  </span>
                  {configs.slice(0, 3).map((c) => (
                    <span
                      key={c}
                      className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2 py-0.5 font-mono text-xs font-medium text-[var(--text-secondary)]"
                    >
                      {c}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
                  {project.reraStatus === 'registered' && project.reraId && (
                    <span className="flex items-center gap-1 text-[var(--success)] font-semibold">
                      <ShieldCheck className="w-3.5 h-3.5" /> RERA
                    </span>
                  )}
                  <span>{project.constructionStatus?.replace(/_/g, ' ')}</span>
                </div>
              </div>
            </Link>
            <div className="absolute right-4 top-1/2 -translate-y-1/2 flex flex-col gap-2">
              <button
                type="button"
                onClick={(e) => onToggleShortlist(project.id, e)}
                aria-label={
                  isShortlisted(project.id)
                    ? `Remove ${project.name} from shortlist`
                    : `Save ${project.name} to shortlist`
                }
                aria-pressed={isShortlisted(project.id)}
                className={`flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border px-3 py-2 text-xs font-semibold transition-colors duration-150 ${
                  isShortlisted(project.id)
                    ? 'border-[var(--primary-strong)] bg-[var(--primary-strong)] text-white'
                    : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] [@media(hover:hover)]:hover:border-[var(--primary-strong)] [@media(hover:hover)]:hover:text-[var(--primary-strong)]'
                }`}
              >
                <Bookmark
                  className={`h-3.5 w-3.5 ${isShortlisted(project.id) ? 'fill-current' : ''}`}
                  aria-hidden="true"
                />
                <span className="hidden whitespace-nowrap sm:inline">
                  {isShortlisted(project.id) ? 'Shortlisted' : 'Shortlist'}
                </span>
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
