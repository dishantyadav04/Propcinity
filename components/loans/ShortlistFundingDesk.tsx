'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Compass,
  ExternalLink,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import type { Project } from '@/types/project'
import {
  constructionCarry,
  deriveRiskFlags,
  planFunding,
  type FinanceProfile,
  type FundingVerdict,
} from '@/lib/finance-engine'
import { formatINR } from '@/lib/finance-calculations'
import { storage, STORAGE_KEYS } from '@/lib/storage'

interface ShortlistFundingDeskProps {
  profile: FinanceProfile
  ratePct: number
  tenureYears: number
  onConsultProject: (projectName: string) => void
}

const VERDICT_META: Record<FundingVerdict, { label: string; cls: string }> = {
  ready: {
    label: 'Funded & Ready',
    cls: 'border-[var(--success)]/30 bg-[var(--success-light)] text-[var(--success)]',
  },
  tight: {
    label: 'Funded · Cash Tight',
    cls: 'border-[var(--warning)]/30 bg-[var(--warning-light)] text-[var(--warning)]',
  },
  short: {
    label: 'Cash Shortfall',
    cls: 'border-[var(--danger)]/30 bg-[var(--danger-light)] text-[var(--danger)]',
  },
  not_eligible: {
    label: 'Not Eligible Yet',
    cls: 'border-[var(--danger)]/30 bg-[var(--danger-light)] text-[var(--danger)]',
  },
}

export default function ShortlistFundingDesk({
  profile,
  ratePct,
  tenureYears,
  onConsultProject,
}: ShortlistFundingDeskProps) {
  const [allProjects, setAllProjects] = useState<Project[]>([])
  const [shortlistIds, setShortlistIds] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [selectedUnitByProject, setSelectedUnitByProject] = useState<Record<string, string>>({})

  useEffect(() => {
    let alive = true
    const curated = storage.get<string[]>(STORAGE_KEYS.CURATED_IDS, [])
    const saved = storage.get<string[]>(STORAGE_KEYS.SAVED_IDS, [])
    const merged = Array.from(new Set([...curated, ...saved]))
    void Promise.resolve().then(() => {
      if (alive) setShortlistIds(merged)
    })

    fetch('/api/projects')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('bad status'))))
      .then((data: Project[]) => {
        if (alive && Array.isArray(data)) setAllProjects(data)
      })
      .catch(() => {
        if (alive) setFailed(true)
      })
      .finally(() => {
        if (alive) setLoading(false)
      })

    return () => {
      alive = false
    }
  }, [])

  const { projectsToEvaluate, isFromShortlist } = useMemo(() => {
    if (allProjects.length === 0) {
      return { projectsToEvaluate: [] as Project[], isFromShortlist: false }
    }
    const shortlisted = allProjects.filter((p) => shortlistIds.includes(p.id) && p.unitConfigs?.length > 0)
    if (shortlisted.length > 0) {
      return { projectsToEvaluate: shortlisted.slice(0, 6), isFromShortlist: true }
    }
    // Show top 4 published Pune projects with unit configs as live funding examples
    const sample = allProjects.filter((p) => p.unitConfigs?.length > 0).slice(0, 4)
    return { projectsToEvaluate: sample, isFromShortlist: false }
  }, [allProjects, shortlistIds])

  const hasProfile = profile.monthlyIncome > 0 && profile.age >= 21

  return (
    <div className="space-y-4">
      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              className="text-base font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {isFromShortlist
                ? `Your Shortlisted Pune Homes Funding Desk (${projectsToEvaluate.length})`
                : 'Pune Homes Funding & RERA Readiness Desk'}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {isFromShortlist
                ? 'Live Maharashtra all-in cost (7% stamp duty + GST), cash surplus/gap, Pre-EMI carry, and bank-approval RERA risks for your saved homes.'
                : 'Shortlist any homes in Explore to see them here automatically. Showing live Pune projects below so you can test funding readiness right now.'}
            </p>
          </div>
          <Link
            href="/explore"
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Explore Pune homes
          </Link>
        </div>

        {!hasProfile && (
          <div className="mt-3 rounded-[var(--radius-xs)] border border-[var(--warning)]/35 bg-[var(--warning-light)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)]">
            Enter your Monthly Income, Savings, and Age in the Borrower Profile bar above to see exact Ready / Tight / Short verdicts for every home below.
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] py-12 text-[var(--text-muted)]">
          <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        </div>
      ) : failed ? (
        <div className="rounded-[var(--radius)] border border-[var(--danger)]/30 bg-[var(--danger-light)] p-4 text-xs text-[var(--danger)]">
          Could not load Pune projects right now. Refresh or open any project page directly to check its Finance &amp; RERA tab.
        </div>
      ) : projectsToEvaluate.length === 0 ? (
        <div className="rounded-[var(--radius)] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center">
          <Building2 className="mx-auto h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
          <p className="mt-2 text-sm font-bold text-[var(--text-primary)]">No projects available yet</p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Browse Explore to shortlist Pune projects and analyze downpayment, stamp duty, and RERA bank risk side by side.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {projectsToEvaluate.map((project) => {
            const selectedUnitId = selectedUnitByProject[project.id] ?? project.unitConfigs[0]?.id
            const unit = project.unitConfigs.find((u) => u.id === selectedUnitId) ?? project.unitConfigs[0]
            if (!unit) return null

            const evalProfile: FinanceProfile = hasProfile
              ? profile
              : { ...profile, monthlyIncome: 150_000, age: 32, savings: 2_000_000 }
            const plan = planFunding(project, unit, evalProfile, { ratePct, tenureYears })
            const carry = constructionCarry(project, plan.eligibleLoan, ratePct, evalProfile)
            const risk = deriveRiskFlags(project)
            const verdict = VERDICT_META[plan.verdict]

            return (
              <article
                key={project.id}
                className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/projects/${project.slug}#finance`}
                        className="text-sm font-bold text-[var(--text-primary)] hover:text-[var(--primary-strong)] hover:underline sm:text-base"
                      >
                        {project.name}
                      </Link>
                      {hasProfile && (
                        <span className={`rounded-[var(--radius-xs)] border px-2 py-0.5 text-[11px] font-semibold ${verdict.cls}`}>
                          {verdict.label}
                        </span>
                      )}
                      {risk.level === 'clear' ? (
                        <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--success)]/30 bg-[var(--success-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--success)]">
                          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                          RERA Clear
                        </span>
                      ) : risk.level === 'blocked' ? (
                        <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--danger)]/30 bg-[var(--danger-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--danger)]">
                          <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                          Bank Risk Blocker
                        </span>
                      ) : risk.level === 'caution' ? (
                        <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--warning)]/30 bg-[var(--warning-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--warning)]">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          RERA Caution ({risk.flags.length})
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">
                      {project.location}, {project.city} · By {project.builderName}
                    </p>
                  </div>

                  {/* Unit config selector */}
                  {project.unitConfigs.length > 1 && (
                    <select
                      aria-label={`Select unit configuration for ${project.name}`}
                      value={unit.id}
                      onChange={(e) =>
                        setSelectedUnitByProject((prev) => ({ ...prev, [project.id]: e.target.value }))
                      }
                      className="min-h-9 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)]"
                    >
                      {project.unitConfigs.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.type} ({u.area} sqft) - {formatINR(u.price)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* All-in Funding Numbers */}
                <dl className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                    <dt className="text-[11px] text-[var(--text-muted)]">All-in Cost (incl. taxes)</dt>
                    <dd className="mt-0.5 font-mono text-sm font-bold text-[var(--text-primary)]">
                      {formatINR(plan.cost.allIn)}
                    </dd>
                    <p className="text-[10px] text-[var(--text-muted)]">
                      Unit {formatINR(unit.price)} + taxes {formatINR(plan.cost.allIn - unit.price)}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                    <dt className="text-[11px] text-[var(--text-muted)]">Eligible Loan ({plan.bindingLimit.toUpperCase()})</dt>
                    <dd className="mt-0.5 font-mono text-sm font-bold text-[var(--primary-strong)]">
                      {formatINR(plan.eligibleLoan)}
                    </dd>
                    <p className="text-[10px] text-[var(--text-muted)]">Est. EMI {formatINR(plan.emi)}/mo</p>
                  </div>
                  <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                    <dt className="text-[11px] text-[var(--text-muted)]">Upfront Cash Needed</dt>
                    <dd className="mt-0.5 font-mono text-sm font-bold text-[var(--text-primary)]">
                      {formatINR(plan.cashNeeded)}
                    </dd>
                    <p
                      className={`text-[10px] font-semibold ${
                        !hasProfile
                          ? 'text-[var(--text-muted)]'
                          : plan.surplus >= 0
                            ? 'text-[var(--success)]'
                            : 'text-[var(--danger)]'
                      }`}
                    >
                      {!hasProfile
                        ? 'Enter savings to check gap'
                        : plan.surplus >= 0
                          ? `Surplus: +${formatINR(plan.surplus)}`
                          : `Shortfall: ${formatINR(Math.abs(plan.surplus))}`}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] p-2.5">
                    <dt className="text-[11px] text-[var(--text-muted)]">
                      {carry ? 'UC Pre-EMI + Rent Carry' : 'Possession Status'}
                    </dt>
                    <dd className="mt-0.5 font-mono text-sm font-bold text-[var(--text-primary)]">
                      {carry ? formatINR(carry.totalCarry) : 'Ready to Move'}
                    </dd>
                    <p className="text-[10px] text-[var(--text-muted)]">
                      {carry
                        ? `${carry.monthsToPossession} mos to possession`
                        : '0% GST · Full EMI from Day 1'}
                    </p>
                  </div>
                </dl>

                {/* Risk flags callout if any */}
                {risk.flags.length > 0 && risk.level !== 'unknown' && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {risk.flags.slice(0, 2).map((flag) => (
                      <span
                        key={flag.code}
                        className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
                      >
                        <AlertTriangle className="h-3 w-3 shrink-0 text-[var(--warning)]" aria-hidden="true" />
                        <span>{flag.message}</span>
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5">
                  <Link
                    href={`/projects/${project.slug}#finance`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary-strong)] hover:underline"
                  >
                    <span>Open full project Finance &amp; RERA check</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => onConsultProject(project.name)}
                    className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--surface-dark)] px-3 py-1 text-xs font-semibold text-white hover:bg-[var(--primary-strong)]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Check bank approval for this home
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
