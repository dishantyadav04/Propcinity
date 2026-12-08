'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowLeft, CalendarDays, MessageSquare, Scale } from 'lucide-react'
import type { Project, UnitConfig } from '@/types/project'
import type { PriceBenchmark } from '@/lib/price-benchmark'
import Card from '@/components/ui/Card'
import Chip from '@/components/ui/Chip'
import ScoreRing from '@/components/ui/ScoreRing'
import BenchmarkBadge from '@/components/property/BenchmarkBadge'
import AdvisorCard from '@/components/consulting/AdvisorCard'
import ProjectLocalitySection from '@/components/project-brief/ProjectLocalitySection'
import ProjectFactsSection from '@/components/project-brief/ProjectFactsSection'
import { buildProjectConsultingSummary, getDefaultLocalityReport } from '@/lib/locality-scoring'
import { MOCK_PUBLIC_ADVISORS } from '@/lib/mock-advisors'
import { formatINR } from '@/lib/finance-calculations'
import { minUnitPrice } from '@/lib/project-metrics'

export function ProjectBriefClient({
  project,
  benchmark,
  allProjects,
}: {
  project: Project
  benchmark?: PriceBenchmark | null
  allProjects: Project[]
}) {
  const [selectedUnit, setSelectedUnit] = useState<UnitConfig | undefined>(project.unitConfigs?.[0])
  const locality = useMemo(
    () => getDefaultLocalityReport(project.location, project.city, 'live_in'),
    [project.location, project.city],
  )
  const summary = useMemo(
    () => buildProjectConsultingSummary(project, allProjects, null, locality),
    [project, allProjects, locality],
  )

  const basePrice = minUnitPrice(project)
  const hero = project.images?.[0] || '/images/property-placeholder.svg'
  const advisor = MOCK_PUBLIC_ADVISORS[0]

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 pb-28 sm:px-6 sm:py-10">
      <Link
        href="/shortlist"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to shortlist</span>
      </Link>

      <div className="mt-5 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-8">
          {/* 1. Verdict & Fit */}
          <Card padding="none" className="overflow-hidden">
            <div className="relative h-64 w-full bg-[var(--surface-raised)] sm:h-80">
              <Image src={hero} alt={project.name} fill className="object-cover" unoptimized />
            </div>
            <div className="flex flex-col justify-between gap-5 p-6 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
                  Consulting Project Brief
                </p>
                <h1
                  className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {project.name}
                </h1>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  {project.location}, {project.city} · by {project.builderName}
                </p>
              </div>
              <ScoreRing
                score={summary.fitScore}
                label={`${project.name} fit score`}
                cappedAt={summary.localityCapped ? 60 : null}
                size="lg"
              />
            </div>
          </Card>

          {/* 2. Why it fits / Watch out */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Card padding="md" className="space-y-3">
              <h2 className="text-base font-bold text-[#166534]" style={{ fontFamily: 'var(--font-display)' }}>
                Why it fits
              </h2>
              <div className="flex flex-wrap gap-2">
                {summary.whyFits.map((item) => (
                  <Chip key={item} tone="fit">{item}</Chip>
                ))}
              </div>
            </Card>
            <Card padding="md" className="space-y-3">
              <h2 className="text-base font-bold text-[#92400E]" style={{ fontFamily: 'var(--font-display)' }}>
                Watch out
              </h2>
              <div className="flex flex-wrap gap-2">
                {summary.watchOuts.length > 0 ? (
                  summary.watchOuts.map((item) => (
                    <Chip key={item} tone="watchout">{item}</Chip>
                  ))
                ) : (
                  <Chip tone="neutral">Confirm draft sale agreement with advocate before booking</Chip>
                )}
              </div>
            </Card>
          </div>

          {/* 3. Price & Total Cost */}
          <section id="price-cost" className="space-y-4">
            <h2 className="text-xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
              Price &amp; Total All-in Cost
            </h2>
            <Card padding="lg" className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Base agreement price</p>
                  <p className="mt-1 text-2xl font-extrabold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                    {basePrice ? formatINR(basePrice) : 'Price on request'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Estimated all-in outlay</p>
                  <p className="mt-1 text-2xl font-extrabold text-[var(--primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                    {summary.allInCost ? formatINR(summary.allInCost) : 'Price on request'}
                  </p>
                </div>
              </div>
              {benchmark && <BenchmarkBadge benchmark={benchmark} />}
            </Card>
          </section>

          {/* 4. Locality Report */}
          <ProjectLocalitySection report={locality} />

          {/* 5, 6, 7. RERA & Facts, Unit Types, Timeline */}
          <ProjectFactsSection
            project={project}
            selectedUnit={selectedUnit}
            onSelectUnit={setSelectedUnit}
          />
        </div>

        {/* Sticky Advisor CTA Rail */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 space-y-4">
            <AdvisorCard
              advisor={advisor}
              ctaLabel={`Ask ${advisor.name.split(' ')[0]} about this project`}
              ctaHref={`/case?project=${encodeURIComponent(project.slug)}`}
            />
            <Card padding="md" className="space-y-2.5">
              <Link
                href={`/decision-room?ids=${encodeURIComponent(project.id)}`}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-4 text-sm font-bold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
              >
                <Scale className="h-4 w-4" aria-hidden="true" />
                <span>Compare in Decision Room</span>
              </Link>
              <Link
                href={`/case?tab=visits&project=${encodeURIComponent(project.slug)}`}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary)] px-4 text-sm font-bold text-white hover:opacity-90"
              >
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
                <span>Book guided site visit</span>
              </Link>
            </Card>
          </div>
        </aside>
      </div>

      {/* Mobile sticky Advisor CTA bar */}
      <div className="fixed inset-x-0 bottom-16 z-40 border-t border-[var(--border)] bg-[var(--surface)]/95 px-4 py-3 backdrop-blur-sm md:hidden">
        <div className="flex items-center gap-2">
          <Link
            href={`/case?project=${encodeURIComponent(project.slug)}`}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary)] px-4 text-sm font-bold text-white"
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            <span>Ask advisor</span>
          </Link>
          <Link
            href={`/decision-room?ids=${encodeURIComponent(project.id)}`}
            aria-label="Compare in Decision Room"
            className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)]"
          >
            <Scale className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  )
}

export default ProjectBriefClient
