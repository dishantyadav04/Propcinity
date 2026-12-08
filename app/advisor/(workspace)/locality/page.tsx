import { requireAdvisor } from '@/lib/advisor-auth'
import { getDefaultLocalityReport } from '@/lib/locality-scoring'
import Card from '@/components/ui/Card'
import ScoreRing from '@/components/ui/ScoreRing'
import DataSourceNote from '@/components/ui/DataSourceNote'
import LocalityStaleFlagForm from '@/components/advisor/LocalityStaleFlagForm'

const TRACKED_LOCALITIES = ['Baner', 'Wakad', 'Hinjewadi', 'Kharadi', 'Viman Nagar', 'Balewadi']

export default async function AdvisorLocalityPage() {
  await requireAdvisor()
  const reports = TRACKED_LOCALITIES.map((loc) => getDefaultLocalityReport(loc))

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
          Locality Intelligence Reference
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Evidence-backed Pune locality metrics. Flag any metric that needs an admin freshness refresh.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {reports.map((report) => (
          <Card key={report.localityName} padding="md" className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-extrabold text-[var(--text-primary)]">{report.localityName}</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {report.cappedByRedFlag ? 'Score capped at 60 due to red risk flag' : 'Standard weighted civic score'}
                </p>
              </div>
              <ScoreRing score={report.finalScore} size="sm" label="Locality" />
            </div>

            <div className="space-y-2 border-t border-[var(--border)] pt-3">
              {report.indicators.slice(0, 3).map((ind) => (
                <div key={ind.key} className="text-xs">
                  <div className="flex items-center justify-between font-semibold text-[var(--text-primary)]">
                    <span>{ind.label}</span>
                    <span className="tabular-nums">{ind.score}/100</span>
                  </div>
                  <DataSourceNote source={ind.source} updatedAt={ind.updatedAt} stale={ind.stale} />
                </div>
              ))}
            </div>

            <LocalityStaleFlagForm locality={report.localityName} />
          </Card>
        ))}
      </div>
    </div>
  )
}
