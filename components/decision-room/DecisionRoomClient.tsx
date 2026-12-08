'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import type { Project } from '@/types/project'
import Card from '@/components/ui/Card'
import ScoreRing from '@/components/ui/ScoreRing'
import Badge from '@/components/ui/Badge'
import Chip from '@/components/ui/Chip'
import DataSourceNote from '@/components/ui/DataSourceNote'
import AdvisorCard from '@/components/consulting/AdvisorCard'
import { MOCK_PUBLIC_ADVISORS } from '@/lib/mock-advisors'
import { buildProjectConsultingSummary, getDefaultLocalityReport } from '@/lib/locality-scoring'
import { formatINR } from '@/lib/finance-calculations'
import { formatPossession } from '@/lib/match-score'
import { minUnitPrice } from '@/lib/project-metrics'

export function DecisionRoomClient({
  projects,
  selectedIds,
}: {
  projects: Project[]
  selectedIds: string[]
}) {
  const finalists = useMemo(() => {
    const picked =
      selectedIds.length > 0
        ? selectedIds
            .map((id) => projects.find((p) => p.id === id || p.slug === id))
            .filter((p): p is Project => Boolean(p))
        : projects.slice(0, 3)
    return (picked.length > 0 ? picked : projects.slice(0, 3)).slice(0, 3).map((project) => {
      const locality = getDefaultLocalityReport(project.location, project.city, 'live_in')
      const summary = buildProjectConsultingSummary(project, projects, null, locality)
      return { project, locality, summary }
    })
  }, [projects, selectedIds])

  const winner = [...finalists].sort((a, b) => b.summary.fitScore - a.summary.fitScore)[0]
  const advisor = MOCK_PUBLIC_ADVISORS[0]

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 pb-24 sm:px-6 sm:py-12">
      <Link
        href="/shortlist"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to shortlist</span>
      </Link>

      <div className="mt-4">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--primary)]">
          Decision Room
        </p>
        <h1
          className="mt-1 text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Side-by-side comparison ({finalists.length} projects)
        </h1>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Best for you verdict */}
          {winner && (
            <Card variant="dark" padding="lg" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="rounded-full bg-[var(--primary)] px-3 py-1 text-xs font-bold text-white">
                  Best for you because...
                </span>
                <span className="text-xs font-semibold text-white/70">
                  Fit score {winner.summary.fitScore}/100
                </span>
              </div>
              <h2
                className="text-2xl font-extrabold text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {winner.project.name} ({winner.project.location})
              </h2>
              <ul className="space-y-2 text-sm text-white/85">
                {winner.summary.whyFits.map((reason) => (
                  <li key={reason} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#4ADE80]" aria-hidden="true" />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Side-by-side comparison table */}
          <Card padding="none" className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)]/60">
                  <th className="w-40 px-4 py-4 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Criteria
                  </th>
                  {finalists.map(({ project }) => (
                    <th key={project.id} className="px-4 py-4">
                      <Link
                        href={`/projects/${project.slug}`}
                        className="text-sm font-bold text-[var(--text-primary)] hover:text-[var(--primary)]"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        {project.name}
                      </Link>
                      <p className="text-xs font-normal text-[var(--text-muted)]">{project.location}</p>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                <tr>
                  <td className="px-4 py-4 font-bold text-[var(--text-secondary)]">Overall Fit</td>
                  {finalists.map(({ project, summary }) => (
                    <td key={project.id} className="px-4 py-4">
                      <ScoreRing
                        score={summary.fitScore}
                        label={`${project.name} score`}
                        cappedAt={summary.localityCapped ? 60 : null}
                        size="sm"
                      />
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-4 font-bold text-[var(--text-secondary)]">Base Price</td>
                  {finalists.map(({ project }) => {
                    const price = minUnitPrice(project)
                    return (
                      <td key={project.id} className="px-4 py-4 font-bold text-[var(--text-primary)]">
                        {price ? `From ${formatINR(price)}` : 'On request'}
                      </td>
                    )
                  })}
                </tr>
                <tr>
                  <td className="px-4 py-4 font-bold text-[var(--text-secondary)]">Total All-in Cost</td>
                  {finalists.map(({ project, summary }) => (
                    <td key={project.id} className="px-4 py-4 font-extrabold text-[var(--primary)]">
                      {summary.allInCost ? formatINR(summary.allInCost) : 'On request'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-4 font-bold text-[var(--text-secondary)]">Commute</td>
                  {finalists.map(({ project, locality }) => (
                    <td key={project.id} className="px-4 py-4 text-xs text-[var(--text-secondary)]">
                      {locality.commuteHints.join(' · ')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-4 font-bold text-[var(--text-secondary)]">Locality Score &amp; 5-yr Range</td>
                  {finalists.map(({ project, locality }) => (
                    <td key={project.id} className="px-4 py-4 space-y-1">
                      <p className="font-bold text-[var(--text-primary)]">
                        {locality.finalScore}/100
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {locality.outlook.lowPct}% / {locality.outlook.basePct}% / {locality.outlook.highPct}% (Low/Base/High)
                      </p>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-4 font-bold text-[var(--text-secondary)]">Risks &amp; Watch-outs</td>
                  {finalists.map(({ project, summary }) => (
                    <td key={project.id} className="px-4 py-4">
                      <div className="flex flex-wrap gap-1.5">
                        {summary.watchOuts.length > 0 ? (
                          summary.watchOuts.map((risk) => (
                            <Chip key={risk} tone="watchout">
                              {risk}
                            </Chip>
                          ))
                        ) : (
                          <Chip tone="fit">No major watch-outs</Chip>
                        )}
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="px-4 py-4 font-bold text-[var(--text-secondary)]">MahaRERA &amp; Possession</td>
                  {finalists.map(({ project }) => (
                    <td key={project.id} className="px-4 py-4 space-y-1">
                      <Badge tone={project.reraStatus === 'registered' ? 'success' : 'warning'}>
                        {project.reraStatus === 'registered' ? 'RERA Registered' : project.reraStatus || 'Check RERA'}
                      </Badge>
                      <p className="text-xs text-[var(--text-muted)]">
                        {project.reraId || 'ID pending'} · {formatPossession(project)}
                      </p>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
            <div className="border-t border-[var(--border)] px-4 py-3">
              <DataSourceNote source="PMC DP, IGR & MahaRERA" updatedAt="2026-11-12" />
            </div>
          </Card>
        </div>

        {/* Sticky Advisor Panel */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="sticky top-24 space-y-4">
            <AdvisorCard
              advisor={advisor}
              ctaLabel={`Ask ${advisor.name.split(' ')[0]}`}
              ctaHref="/case"
            />
            <Card variant="raised" padding="md" className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Latest advisor recommendation
              </p>
              <p className="text-sm leading-relaxed text-[var(--text-primary)]">
                &ldquo;Compare carpet area efficiency and approach-road remarks before booking a site visit. I can walk you through the draft sale agreement for whichever finalist you prefer.&rdquo;
              </p>
              <Link
                href="/case?tab=visits"
                className="inline-flex min-h-10 w-full items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-4 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
              >
                Schedule joint site visit
              </Link>
            </Card>
          </div>
        </aside>
      </div>
    </div>
  )
}

export default DecisionRoomClient
