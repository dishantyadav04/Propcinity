'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, CalendarDays, Check, MessageSquare, Scale } from 'lucide-react'
import type { Project } from '@/types/project'
import type { UserIntent } from '@/types/user'
import Card from '@/components/ui/Card'
import Chip from '@/components/ui/Chip'
import ScoreRing from '@/components/ui/ScoreRing'
import Badge from '@/components/ui/Badge'
import EmptyState from '@/components/ui/EmptyState'
import {
  buildProjectConsultingSummary,
  getDefaultLocalityReport,
} from '@/lib/locality-scoring'
import { formatINR } from '@/lib/finance-calculations'
import { formatPossession } from '@/lib/match-score'
import { storage, STORAGE_KEYS } from '@/lib/storage'

const MAX_SHORTLIST = 8
const MAX_COMPARE = 3

function loadSavedIntent(): UserIntent | null {
  if (typeof window === 'undefined') return null
  return storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null)
}

export function ShortlistClient({ projects }: { projects: Project[] }) {
  const [intent] = useState<UserIntent | null>(loadSavedIntent)
  const [compareIds, setCompareIds] = useState<string[]>([])

  const curated = useMemo(() => {
    const goal = intent?.purpose === 'investment' ? 'invest' : 'live_in'
    return projects
      .map((project) => {
        const locality = getDefaultLocalityReport(project.location, project.city, goal)
        const summary = buildProjectConsultingSummary(project, projects, intent, locality)
        return { project, locality, summary }
      })
      .sort((a, b) => b.summary.fitScore - a.summary.fitScore)
      .slice(0, MAX_SHORTLIST)
  }, [projects, intent])

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id)
      if (prev.length >= MAX_COMPARE) return [...prev.slice(1), id]
      return [...prev, id]
    })
  }

  const compareHref = `/decision-room${compareIds.length ? `?ids=${encodeURIComponent(compareIds.join(','))}` : ''}`

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 pb-32 sm:px-6 sm:py-12">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--primary)]">
            Curated Shortlist
          </p>
          <h1
            className="mt-2 text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Your top {curated.length} pick{curated.length === 1 ? '' : 's'}
          </h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <Chip>{intent?.city || 'Pune'}</Chip>
            {intent?.budget?.max ? <Chip>Up to {formatINR(intent.budget.max)}</Chip> : null}
            {intent?.subLocations?.slice(0, 3).map((loc) => (
              <Chip key={loc}>{loc}</Chip>
            ))}
          </div>
        </div>
        <Link
          href="/start"
          className="inline-flex min-h-10 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-4 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
        >
          Refine decision profile
        </Link>
      </div>

      {curated.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="No shortlisted projects yet"
            description="Complete your decision profile so we can narrow Pune inventory to 5 to 10 high-fit homes."
            actionLabel="Build my decision profile"
            actionHref="/start"
          />
        </div>
      ) : (
        <div className="mt-8 space-y-5">
          {curated.map(({ project, summary }) => {
            const selected = compareIds.includes(project.id)
            const hero = project.images?.[0] || '/images/property-placeholder.svg'

            return (
              <Card key={project.id} padding="none" className="overflow-hidden">
                <div className="grid grid-cols-1 md:grid-cols-12">
                  <div className="relative h-52 bg-[var(--surface-raised)] md:col-span-4 md:h-auto">
                    <Image
                      src={hero}
                      alt={project.name}
                      fill
                      className="object-cover"
                      unoptimized
                    />
                  </div>

                  <div className="flex flex-col justify-between gap-4 p-5 md:col-span-8">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <Link
                          href={`/projects/${project.slug}`}
                          className="text-xl font-bold text-[var(--text-primary)] hover:text-[var(--primary)]"
                          style={{ fontFamily: 'var(--font-display)' }}
                        >
                          {project.name}
                        </Link>
                        <p className="mt-1 text-xs font-semibold text-[var(--text-muted)]">
                          {project.location}, {project.city} · {project.builderName}
                          {project.reraId ? ` · RERA ${project.reraId}` : ''} · {formatPossession(project)}
                        </p>
                      </div>
                      <ScoreRing
                        score={summary.fitScore}
                        label={`${project.name} fit score`}
                        cappedAt={summary.localityCapped ? 60 : null}
                        size="sm"
                      />
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {summary.whyFits.map((reason) => (
                          <Chip key={reason} tone="fit">
                            {reason}
                          </Chip>
                        ))}
                      </div>
                      {summary.watchOuts.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {summary.watchOuts.map((risk) => (
                            <Chip key={risk} tone="watchout">
                              {risk}
                            </Chip>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col justify-between gap-4 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-center">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="text-lg font-extrabold text-[var(--text-primary)]"
                            style={{ fontFamily: 'var(--font-display)' }}
                          >
                            {summary.allInCost ? `${formatINR(summary.allInCost)} all-in` : 'Price on request'}
                          </span>
                          {summary.priceBenchmark && (
                            <Badge
                              tone={
                                summary.priceBenchmark.band === 'below'
                                  ? 'success'
                                  : summary.priceBenchmark.band === 'above'
                                    ? 'warning'
                                    : 'neutral'
                              }
                            >
                              {summary.priceBenchmark.band === 'in_line'
                                ? 'At median'
                                : `${Math.abs(Math.round(summary.priceBenchmark.deltaPct))}% ${summary.priceBenchmark.band} median`}
                            </Badge>
                          )}
                        </div>
                        {summary.monthlyEmi ? (
                          <p className="text-xs text-[var(--text-muted)]">
                            Est. EMI {formatINR(summary.monthlyEmi)} / mo
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => toggleCompare(project.id)}
                          aria-pressed={selected}
                          className={`inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-xs)] border px-3.5 text-xs font-bold transition-colors ${
                            selected
                              ? 'border-[var(--primary)] bg-[var(--primary-light)] text-[var(--primary)]'
                              : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-raised)]'
                          }`}
                        >
                          {selected ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Scale className="h-3.5 w-3.5" aria-hidden="true" />}
                          <span>{selected ? 'Comparing' : 'Compare'}</span>
                        </button>
                        <Link
                          href={`/case?project=${encodeURIComponent(project.slug)}`}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                        >
                          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Ask advisor</span>
                        </Link>
                        <Link
                          href={`/case?tab=visits&project=${encodeURIComponent(project.slug)}`}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary)] px-3.5 text-xs font-bold text-white hover:opacity-90"
                        >
                          <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Book visit</span>
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* Secondary browse all link (no infinite scroll) */}
      <div className="mt-10 text-center">
        <Link
          href="/shortlist/all"
          className="text-sm font-semibold text-[var(--text-muted)] underline-offset-4 hover:text-[var(--text-primary)] hover:underline"
        >
          Browse all projects
        </Link>
      </div>

      {/* Sticky Compare Bar */}
      {compareIds.length > 0 && (
        <div className="fixed inset-x-0 bottom-16 z-40 px-4 md:bottom-6">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-dark)] px-5 py-3.5 text-white shadow-[var(--shadow-lg)]">
            <p className="text-sm font-bold">
              {compareIds.length} of {MAX_COMPARE} selected for Decision Room
            </p>
            <Link
              href={compareHref}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--primary)] px-4 text-xs font-bold text-white hover:opacity-90 sm:text-sm"
            >
              <span>Open Decision Room ({compareIds.length}/{MAX_COMPARE})</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}

export default ShortlistClient
