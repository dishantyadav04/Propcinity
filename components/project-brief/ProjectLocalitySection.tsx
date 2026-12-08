import { Car } from 'lucide-react'
import Card from '@/components/ui/Card'
import ScoreRing from '@/components/ui/ScoreRing'
import RangeBar from '@/components/ui/RangeBar'
import Chip from '@/components/ui/Chip'
import Badge from '@/components/ui/Badge'
import DataSourceNote from '@/components/ui/DataSourceNote'
import type { LocalityReport } from '@/lib/locality-scoring'

export function ProjectLocalitySection({ report }: { report: LocalityReport }) {
  return (
    <section id="locality-report" className="space-y-4">
      <h2 className="text-xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
        Locality Report — {report.localityName}
      </h2>

      <Card padding="lg" className="space-y-6">
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-center">
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Present civic &amp; market profile
            </p>
            {report.commuteHints.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {report.commuteHints.map((hint) => (
                  <Chip key={hint} icon={<Car className="h-3.5 w-3.5" aria-hidden="true" />}>
                    {hint}
                  </Chip>
                ))}
              </div>
            )}
          </div>
          <ScoreRing
            score={report.finalScore}
            label={`${report.localityName} score`}
            cappedAt={report.cappedAt}
            size="md"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {report.indicators.map((ind) => (
            <div key={ind.key} className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/50 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)]">{ind.label}</span>
                <span className="text-sm font-extrabold text-[var(--primary)]">{ind.score}/100</span>
              </div>
              {ind.valueLabel && <p className="text-xs text-[var(--text-secondary)]">{ind.valueLabel}</p>}
              <DataSourceNote source={ind.source} updatedAt={ind.updatedAt} stale={ind.stale} />
            </div>
          ))}
        </div>

        <div className="border-t border-[var(--border)] pt-5">
          <RangeBar
            title={`Future ${report.outlook.horizonYears}-Year Value Outlook (Low / Base / High)`}
            lowLabel={`${report.outlook.lowPct}% / yr`}
            baseLabel={`${report.outlook.basePct}% / yr`}
            highLabel={`${report.outlook.highPct}% / yr`}
            assumptions={report.outlook.assumptions}
          />
          <div className="mt-3">
            <DataSourceNote source={report.outlook.source} updatedAt={report.outlook.updatedAt} />
          </div>
        </div>

        <div className="space-y-2.5 border-t border-[var(--border)] pt-5">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">Locality risk flags</h3>
          <ul className="space-y-2">
            {report.riskFlags.map((flag, i) => (
              <li key={`${flag.category}-${i}`} className="flex flex-col gap-1 text-xs">
                <div className="flex items-center gap-2">
                  <Badge tone={flag.severity === 'green' ? 'success' : flag.severity === 'amber' ? 'warning' : 'danger'}>
                    {flag.severity.toUpperCase()}
                  </Badge>
                  <span className="font-bold text-[var(--text-primary)]">{flag.summary}</span>
                </div>
                <DataSourceNote source={flag.source} updatedAt={flag.updatedAt} />
              </li>
            ))}
          </ul>
        </div>
      </Card>
    </section>
  )
}

export default ProjectLocalitySection
