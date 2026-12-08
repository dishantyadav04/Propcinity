import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import CostOfOwnershipPanel from '@/components/property/CostOfOwnershipPanel'
import TimelineSection from '@/components/property/TimelineSection'
import type { Project, UnitConfig } from '@/types/project'
import { formatINR } from '@/lib/finance-calculations'
import { formatPossession } from '@/lib/match-score'

export function ProjectFactsSection({
  project,
  selectedUnit,
  onSelectUnit,
}: {
  project: Project
  selectedUnit?: UnitConfig
  onSelectUnit: (u: UnitConfig) => void
}) {
  const units = project.unitConfigs ?? []
  const activeUnit = selectedUnit ?? units[0]

  return (
    <div className="space-y-8">
      {/* RERA & Facts */}
      <section id="rera-facts" className="space-y-4">
        <h2 className="text-xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
          MahaRERA &amp; Key Facts
        </h2>
        <Card padding="lg" className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">MahaRERA Status</p>
            <div className="mt-1.5">
              <Badge tone={project.reraStatus === 'registered' ? 'success' : 'warning'}>
                {project.reraStatus === 'registered' ? 'Registered' : project.reraStatus || 'Check portal'}
              </Badge>
            </div>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">RERA ID</p>
            <p className="mt-1.5 text-sm font-bold text-[var(--text-primary)]">{project.reraId || 'Verify before booking'}</p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Developer</p>
            <p className="mt-1.5 text-sm font-bold text-[var(--text-primary)]">{project.builderName}</p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Possession</p>
            <p className="mt-1.5 text-sm font-bold text-[var(--text-primary)]">{formatPossession(project)}</p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Land / Towers</p>
            <p className="mt-1.5 text-sm font-bold text-[var(--text-primary)]">
              {[
                project.landParcelAcres ? `${project.landParcelAcres} acres` : null,
                project.totalTowers ? `${project.totalTowers} towers` : null,
              ]
                .filter(Boolean)
                .join(' · ') || 'Details in RERA'}
            </p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Litigation Flag</p>
            <p className="mt-1.5 text-sm font-bold text-[var(--text-primary)]">
              {project.litigation ? 'Flagged — advocate review required' : 'None disclosed'}
            </p>
          </div>
        </Card>
      </section>

      {/* Unit Types & Total Cost */}
      <section id="units" className="space-y-4">
        <h2 className="text-xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
          Unit Types &amp; All-in Outlay
        </h2>
        {units.length > 0 ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {units.map((u) => {
                const isSelected = activeUnit?.id === u.id
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => onSelectUnit(u)}
                    aria-pressed={isSelected}
                    className={`rounded-[var(--radius-sm)] border p-4 text-left transition-colors ${
                      isSelected
                        ? 'border-[var(--primary)] bg-[var(--primary-light)]'
                        : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-raised)]'
                    }`}
                  >
                    <p className="text-base font-bold text-[var(--text-primary)]">{u.type}</p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {u.area ? `${u.area} sq ft carpet` : 'Area on request'}
                    </p>
                    <p className="mt-2 text-lg font-extrabold text-[var(--primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                      {u.price ? formatINR(u.price) : 'Price on request'}
                    </p>
                  </button>
                )
              })}
            </div>
            {activeUnit && <CostOfOwnershipPanel project={project} unit={activeUnit} />}
          </div>
        ) : (
          <Card padding="md">
            <p className="text-sm text-[var(--text-secondary)]">
              Unit configurations are being verified. Ask your advisor for the latest developer price sheet.
            </p>
          </Card>
        )}
      </section>

      {/* Construction Timeline */}
      <section id="timeline" className="space-y-4">
        <h2 className="text-xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
          Construction &amp; Possession Timeline
        </h2>
        <Card padding="lg">
          <TimelineSection
            reraNumber={project.reraId || 'Pending'}
            possessionDate={formatPossession(project)}
            launchDate={project.constructionStatus === 'ready_to_move' ? 'Completed' : 'Active phase'}
          />
        </Card>
      </section>
    </div>
  )
}

export default ProjectFactsSection
