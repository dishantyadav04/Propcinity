'use client'

import { ShieldAlert, ShieldCheck } from 'lucide-react'
import type { ReraProjectDossier } from '@/lib/rera/types'
import { formatReraDate } from '@/lib/rera/format'
import { EmptyNote, severityPillClass } from './rera-section-ui'

export function ReraProfessionalsTab({ dossier }: { dossier: ReraProjectDossier }) {
  return (
    <div className="space-y-4">
      {dossier.professionals.length === 0 ? (
        <EmptyNote message="Project professionals (Architect, Engineer, CA, Agents) were not disclosed in this snapshot." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {dossier.professionals.map((prof, idx) => (
            <div
              key={`${prof.role}-${prof.name}-${idx}`}
              className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3.5 text-xs"
            >
              <span className="inline-flex rounded-[var(--radius-xs)] border border-[var(--primary-strong)]/20 bg-[var(--primary-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary-strong)]">
                {prof.role}
              </span>
              <p className="mt-2 text-sm font-bold text-[var(--text-primary)]">{prof.name}</p>
              {prof.entityName && (
                <p className="mt-0.5 text-[var(--text-secondary)]">{prof.entityName}</p>
              )}
              {prof.registrationNo && (
                <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                  Reg: {prof.registrationNo}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {dossier.sroMemberships.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-semibold text-[var(--text-muted)]">
            Self-Regulatory Organization (SRO) memberships
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {dossier.sroMemberships.map((sro, idx) => (
              <div
                key={`${sro.sroBody}-${idx}`}
                className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3 text-xs"
              >
                <p className="font-bold text-[var(--text-primary)]">{sro.sroBody}</p>
                <p className="mt-0.5 text-[var(--text-muted)]">
                  Membership:{' '}
                  <span className="font-mono">{sro.membershipNo || 'Not reported'}</span>
                  {sro.lifetime ? ' (Lifetime)' : ''}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function ReraComplaintsTab({ dossier }: { dossier: ReraProjectDossier }) {
  return (
    <div>
      {dossier.complaints.length === 0 ? (
        <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--success)]/30 bg-[var(--success-light)] p-4 text-xs font-semibold text-[var(--success)]">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          Zero MahaRERA complaints recorded in the latest weekly snapshot.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--background)] text-xs font-semibold text-[var(--text-muted)]">
                <th className="px-3.5 py-2.5">Complaint No.</th>
                <th className="px-3.5 py-2.5">Type</th>
                <th className="px-3.5 py-2.5">Filed by</th>
                <th className="px-3.5 py-2.5">Filed date</th>
                <th className="px-3.5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {dossier.complaints.map((c) => (
                <tr key={c.id}>
                  <td className="px-3.5 py-2.5 font-mono font-semibold text-[var(--text-primary)]">
                    {c.complaintNo}
                    {c.isEscalated && (
                      <span className="ml-2 inline-flex items-center gap-0.5 rounded-[var(--radius-xs)] border border-[var(--danger)]/30 bg-[var(--danger-light)] px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[var(--danger)]">
                        <ShieldAlert className="h-3 w-3" aria-hidden="true" /> Escalated
                      </span>
                    )}
                  </td>
                  <td className="px-3.5 py-2.5">{c.complaintType}</td>
                  <td className="px-3.5 py-2.5">{c.complainantRole}</td>
                  <td className="px-3.5 py-2.5 whitespace-nowrap font-mono">
                    {formatReraDate(c.filingDate)}
                  </td>
                  <td className="px-3.5 py-2.5 font-semibold text-[var(--text-secondary)]">
                    {c.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function ReraChangelogTab({ dossier }: { dossier: ReraProjectDossier }) {
  return (
    <div>
      {dossier.changelog.length === 0 ? (
        <EmptyNote message="No changes detected across weekly MahaRERA snapshots yet. Future weekly diffs (possession extensions, construction progress, new filings or complaints) will appear here." />
      ) : (
        <ol className="space-y-3">
          {dossier.changelog.map((evt) => (
            <li
              key={evt.id}
              className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex rounded-[var(--radius-xs)] border px-2 py-0.5 text-[11px] font-semibold ${severityPillClass(evt.severity)}`}
                  >
                    {evt.category}
                  </span>
                  <span className="font-bold text-[var(--text-primary)]">{evt.summary}</span>
                </div>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  {formatReraDate(evt.date || evt.detectedAt)}
                </span>
              </div>
              {(evt.previousValue || evt.newValue) && (
                <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                  {evt.previousValue ? `${evt.previousValue} to ` : ''}
                  <strong className="font-semibold text-[var(--text-primary)]">
                    {evt.newValue}
                  </strong>
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
