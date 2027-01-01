'use client'

import type React from 'react'
import { Plus, X } from 'lucide-react'
import type { Project } from '@/types/project'

interface ProjectReraAndLegalSectionProps {
  project: Partial<Project>
  setProject: React.Dispatch<React.SetStateAction<Partial<Project>>>
  errors: Record<string, string[]>
  renderFieldError: (field: string) => React.ReactNode
  newPro: string
  setNewPro: (v: string) => void
  newCon: string
  setNewCon: (v: string) => void
}

export function ProjectReraAndLegalSection({
  project,
  setProject,
  errors,
  renderFieldError,
  newPro,
  setNewPro,
  newCon,
  setNewCon,
}: ProjectReraAndLegalSectionProps) {
  return (
    <>
      {/* RERA Status */}
      <div
        id="rera"
        className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6"
      >
        <h3 className="text-sm font-bold text-[var(--text-primary)]">RERA status</h3>
        <div className="max-w-xs">
          <select
            aria-label="RERA registration status"
            value={project.reraStatus || 'not_registered'}
            onChange={(e) =>
              setProject({ ...project, reraStatus: e.target.value as Project['reraStatus'] })
            }
            className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 text-sm ${
              errors.rera_status ? 'border-[var(--danger)]' : 'border-[var(--border)]'
            }`}
          >
            <option value="registered">Registered</option>
            <option value="expired">Expired</option>
            <option value="pending">Pending</option>
            <option value="not_registered">Not Registered</option>
          </select>
          {renderFieldError('rera_status')}
        </div>
      </div>

      {/* RERA Registrations */}
      <div className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
        <h3 className="text-sm font-bold text-[var(--text-primary)]">RERA registrations</h3>
        <p className="text-xs text-[var(--text-muted)]">
          Add one or multiple RERA registration numbers. Each gets its own QR code on the property
          page.
        </p>

        <div className="space-y-3">
          {(project.reraRegistrations || []).map((reg, idx) => (
            <div
              key={reg.id}
              className="space-y-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/60 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-[var(--text-secondary)]">
                  Registration #{idx + 1}
                </span>
                <button
                  type="button"
                  aria-label={`Remove RERA registration ${idx + 1}`}
                  onClick={() =>
                    setProject({
                      ...project,
                      reraRegistrations: (project.reraRegistrations || []).filter(
                        (r) => r.id !== reg.id,
                      ),
                    })
                  }
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--danger)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label
                    htmlFor={`rera-id-${idx}`}
                    className="text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    RERA number *
                  </label>
                  <input
                    id={`rera-id-${idx}`}
                    type="text"
                    value={reg.reraId}
                    onChange={(e) =>
                      setProject({
                        ...project,
                        reraRegistrations: (project.reraRegistrations || []).map((r) =>
                          r.id === reg.id ? { ...r, reraId: e.target.value } : r,
                        ),
                      })
                    }
                    placeholder="e.g. P52100047931"
                    className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3 py-2 font-mono text-sm focus:border-[var(--primary-strong)] focus-visible:outline-none ${
                      errors[`rera_registrations.${idx}.reraId`]
                        ? 'border-[var(--danger)]'
                        : 'border-[var(--border)]'
                    }`}
                  />
                  {renderFieldError(`rera_registrations.${idx}.reraId`)}
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor={`rera-link-${idx}`}
                    className="text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    RERA portal link
                  </label>
                  <input
                    id={`rera-link-${idx}`}
                    type="url"
                    value={reg.reraLink || ''}
                    onChange={(e) =>
                      setProject({
                        ...project,
                        reraRegistrations: (project.reraRegistrations || []).map((r) =>
                          r.id === reg.id ? { ...r, reraLink: e.target.value } : r,
                        ),
                      })
                    }
                    placeholder="https://maharera.mahaonline.gov.in/..."
                    className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--primary-strong)] focus-visible:outline-none ${
                      errors[`rera_registrations.${idx}.reraLink`]
                        ? 'border-[var(--danger)]'
                        : 'border-[var(--border)]'
                    }`}
                  />
                  {renderFieldError(`rera_registrations.${idx}.reraLink`)}
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor={`rera-desc-${idx}`}
                    className="text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Description (optional)
                  </label>
                  <input
                    id={`rera-desc-${idx}`}
                    type="text"
                    value={reg.description || ''}
                    onChange={(e) =>
                      setProject({
                        ...project,
                        reraRegistrations: (project.reraRegistrations || []).map((r) =>
                          r.id === reg.id ? { ...r, description: e.target.value } : r,
                        ),
                      })
                    }
                    placeholder="e.g. Tower 1-2"
                    className={`w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--primary-strong)] focus-visible:outline-none ${
                      errors[`rera_registrations.${idx}.description`]
                        ? 'border-[var(--danger)]'
                        : 'border-[var(--border)]'
                    }`}
                  />
                  {renderFieldError(`rera_registrations.${idx}.description`)}
                </div>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            setProject({
              ...project,
              reraRegistrations: [
                ...(project.reraRegistrations || []),
                { id: crypto.randomUUID(), reraId: '', reraLink: '', description: '' },
              ],
            })
          }
          className="flex items-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-light)] px-4 py-2 text-xs font-semibold text-[var(--primary-strong)] transition-colors duration-150 hover:bg-[var(--primary-strong)] hover:text-white"
        >
          <Plus className="h-3.5 w-3.5" /> Add RERA registration
        </button>
      </div>

      {/* Legal & Compliance */}
      <div
        id="legal"
        className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6"
      >
        <h3 className="text-sm font-bold text-[var(--text-primary)]">Legal &amp; compliance</h3>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={project.litigation || false}
                onChange={(e) => setProject({ ...project, litigation: e.target.checked })}
                className="h-4 w-4 rounded border-[var(--border)] accent-[var(--primary-strong)]"
              />
              <span className="text-sm font-medium text-[var(--text-primary)]">Litigation</span>
            </label>
            {project.litigation && (
              <div className="space-y-1 pl-7">
                <label
                  htmlFor="project-litigation-details"
                  className="text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Litigation details
                </label>
                <textarea
                  id="project-litigation-details"
                  value={project.litigationDetails || ''}
                  onChange={(e) => setProject({ ...project, litigationDetails: e.target.value })}
                  className={`min-h-[80px] w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 text-sm ${
                    errors.litigation_details
                      ? 'border-[var(--danger)]'
                      : 'border-[var(--border)]'
                  }`}
                  placeholder="Describe any ongoing litigation..."
                />
                {renderFieldError('litigation_details')}
              </div>
            )}
          </div>
          <div className="space-y-4">
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={project.commencementCertificate || false}
                onChange={(e) =>
                  setProject({ ...project, commencementCertificate: e.target.checked })
                }
                className="h-4 w-4 rounded border-[var(--border)] accent-[var(--primary-strong)]"
              />
              <span className="text-sm font-medium text-[var(--text-primary)]">
                Commencement certificate
              </span>
            </label>
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={project.occupancyCertificate || false}
                onChange={(e) =>
                  setProject({ ...project, occupancyCertificate: e.target.checked })
                }
                className="h-4 w-4 rounded border-[var(--border)] accent-[var(--primary-strong)]"
              />
              <span className="text-sm font-medium text-[var(--text-primary)]">
                Occupancy certificate
              </span>
            </label>
          </div>
        </div>
        <div className="space-y-1">
          <label
            htmlFor="project-legal-notes"
            className="text-xs font-semibold text-[var(--text-secondary)]"
          >
            Legal notes
          </label>
          <textarea
            id="project-legal-notes"
            value={project.legalNotes || ''}
            onChange={(e) => setProject({ ...project, legalNotes: e.target.value })}
            className={`min-h-[80px] w-full rounded-[var(--radius-xs)] border bg-[var(--surface)] px-3.5 py-2.5 text-sm ${
              errors.legal_notes ? 'border-[var(--danger)]' : 'border-[var(--border)]'
            }`}
            placeholder="Any additional legal notes..."
          />
          {renderFieldError('legal_notes')}
        </div>
      </div>

      {/* Pros & Cons */}
      <div id="pros-cons" className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
          <h3 className="text-sm font-bold text-[var(--success)]">Pros</h3>
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="Add a project pro"
              value={newPro}
              onChange={(e) => setNewPro(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  const trimmed = newPro.trim()
                  if (trimmed) {
                    setProject({ ...project, pros: [...(project.pros || []), trimmed] })
                    setNewPro('')
                  }
                }
              }}
              className="flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
              placeholder="Add a pro..."
            />
            <button
              type="button"
              aria-label="Add pro"
              onClick={() => {
                const trimmed = newPro.trim()
                if (trimmed) {
                  setProject({ ...project, pros: [...(project.pros || []), trimmed] })
                  setNewPro('')
                }
              }}
              className="rounded-[var(--radius-xs)] bg-[var(--success-light)] p-2 text-[var(--success)] transition-colors duration-150 hover:opacity-80"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-2">
            {project.pros?.map((pro, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-[var(--radius-xs)] bg-[var(--surface-raised)] p-2 text-xs"
              >
                <span>{pro}</span>
                <button
                  type="button"
                  aria-label={`Remove pro ${pro}`}
                  onClick={() =>
                    setProject({
                      ...project,
                      pros: project.pros?.filter((_, idx) => idx !== i),
                    })
                  }
                  className="text-[var(--danger)]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            {renderFieldError('pros')}
          </div>
        </div>

        <div className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6">
          <h3 className="text-sm font-bold text-[var(--danger)]">Cons</h3>
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="Add a project con"
              value={newCon}
              onChange={(e) => setNewCon(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  const trimmed = newCon.trim()
                  if (trimmed) {
                    setProject({ ...project, cons: [...(project.cons || []), trimmed] })
                    setNewCon('')
                  }
                }
              }}
              className="flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
              placeholder="Add a con..."
            />
            <button
              type="button"
              aria-label="Add con"
              onClick={() => {
                const trimmed = newCon.trim()
                if (trimmed) {
                  setProject({ ...project, cons: [...(project.cons || []), trimmed] })
                  setNewCon('')
                }
              }}
              className="rounded-[var(--radius-xs)] bg-[var(--danger-light)] p-2 text-[var(--danger)] transition-colors duration-150 hover:opacity-80"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-2">
            {project.cons?.map((con, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-[var(--radius-xs)] bg-[var(--surface-raised)] p-2 text-xs"
              >
                <span>{con}</span>
                <button
                  type="button"
                  aria-label={`Remove con ${con}`}
                  onClick={() =>
                    setProject({
                      ...project,
                      cons: project.cons?.filter((_, idx) => idx !== i),
                    })
                  }
                  className="text-[var(--danger)]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            {renderFieldError('cons')}
          </div>
        </div>
      </div>
    </>
  )
}
