'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Bot, ShieldCheck } from 'lucide-react'
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import type { StaffRole, VerificationFinding } from '@/types/advisor'

const CHECKLISTS_BY_PROPERTY: Record<'flat' | 'house' | 'land', Array<{ category: VerificationFinding['category']; label: string; aiHint: string }>> = {
  flat: [
    { category: 'title', label: '30-year Title Search & 7/12 Extract', aiHint: 'AI assist only — verify chain of ownership and encumbrances manually.' },
    { category: 'rera', label: 'MahaRERA Registration & Quarterly Progress', aiHint: 'AI assist only — confirm promoter litigation and revised completion dates.' },
    { category: 'approvals', label: 'PMC / PMRDA Sanctioned Plan & Commencement Certificate', aiHint: 'AI assist only — confirm floor-wise CC matches quoted floor.' },
    { category: 'agreement', label: 'Draft Agreement for Sale (Carpet Area & Delay Penalty)', aiHint: 'AI assist only — advocate sign-off required on one-sided clauses.' },
  ],
  house: [
    { category: 'title', label: 'NA Order, Title Deed & Mutation (Ferfar)', aiHint: 'AI assist only — advocate sign-off required on NA conversion.' },
    { category: 'approvals', label: 'Sanctioned Building Plan & Completion Certificate', aiHint: 'AI assist only — check setback compliance and FSI utilization.' },
    { category: 'agreement', label: 'Sale Deed & Possession Indemnity Clauses', aiHint: 'AI assist only — verify encumbrance certificate and society NOC.' },
  ],
  land: [
    { category: 'title', label: '7/12, 8A, Ferfar & 30-year Search Report', aiHint: 'AI assist only — advocate sign-off required on tribal/tenancy restrictions.' },
    { category: 'approvals', label: 'Zone Certificate, NA Permission & Layout Sanction', aiHint: 'AI assist only — confirm residential zone & DP reservation clearance.' },
    { category: 'locality_risk', label: 'Demarcation, Access Road & Flood/Hill-Slope Check', aiHint: 'AI assist only — confirm physical demarcation on government map.' },
  ],
}

export default function VerificationReviewWorkspace({
  staffRole,
  cases,
}: {
  staffRole: StaffRole
  cases: Array<{ id: string; label: string; propertyType: 'flat' | 'house' | 'land' }>
}) {
  const isLegalReviewer = staffRole === 'legal_reviewer'
  const [selectedCaseId, setSelectedCaseId] = useState(cases[0]?.id ?? '')
  const [projectId, setProjectId] = useState('')
  const [propertyType, setPropertyType] = useState<'flat' | 'house' | 'land'>(cases[0]?.propertyType ?? 'flat')
  const [status, setStatus] = useState<'green' | 'amber' | 'red'>('green')
  const [advocateNotes, setAdvocateNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const checklist = CHECKLISTS_BY_PROPERTY[propertyType]

  const submitSignOff = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isLegalReviewer) {
      toast.error('Only a licensed legal reviewer can sign off verification summaries.')
      return
    }
    if (!selectedCaseId || !projectId.trim() || advocateNotes.trim().length < 5) {
      toast.error('Select a case, project ID/slug, and enter advocate sign-off notes.')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch(`/api/advisor/verification/${selectedCaseId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: projectId.trim(),
          status,
          findings: checklist.map((item) => ({
            category: item.category,
            label: item.label,
            status,
            summary: `${item.label} reviewed by licensed advocate.`,
          })),
          locality_flags: [],
          advocate_notes: advocateNotes.trim(),
          sign_off: true,
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(json?.error ?? 'Could not publish verification summary')
        return
      }
      toast.success('Verification summary signed off and published to buyer')
      setAdvocateNotes('')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card padding="lg" className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div>
          <h2 className="text-base font-extrabold text-[var(--text-primary)]">
            Legal Advocate Verification Workbench
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            AI extraction notes are strictly assistive. Final Green / Amber / Red verdict requires human licensed advocate sign-off.
          </p>
        </div>
        <Badge tone={isLegalReviewer ? 'success' : 'warning'}>
          {isLegalReviewer ? 'Licensed legal reviewer' : `Role: ${staffRole} — sign-off locked`}
        </Badge>
      </div>

      <form onSubmit={(e) => void submitSignOff(e)} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="verif-case" className="block text-xs font-bold text-[var(--text-primary)]">
              Case
            </label>
            <select
              id="verif-case"
              value={selectedCaseId}
              onChange={(e) => setSelectedCaseId(e.target.value)}
              className="mt-1 min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
            >
              {cases.length === 0 ? (
                <option value="">No assigned cases</option>
              ) : (
                cases.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label htmlFor="verif-project" className="block text-xs font-bold text-[var(--text-primary)]">
              Project ID or slug
            </label>
            <input
              id="verif-project"
              type="text"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              placeholder="e.g. baner-park-residences"
              className="mt-1 min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
            />
          </div>

          <div>
            <label htmlFor="verif-prop-type" className="block text-xs font-bold text-[var(--text-primary)]">
              Checklist template
            </label>
            <select
              id="verif-prop-type"
              value={propertyType}
              onChange={(e) => setPropertyType(e.target.value as 'flat' | 'house' | 'land')}
              className="mt-1 min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
            >
              <option value="flat">Flat / Apartment</option>
              <option value="house">Independent House</option>
              <option value="land">Plot / Land</option>
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
            Required document checklist ({propertyType})
          </p>
          {checklist.map((item) => (
            <div
              key={item.label}
              className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/40 p-3"
            >
              <p className="text-sm font-bold text-[var(--text-primary)]">{item.label}</p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--primary)]">
                <Bot className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {item.aiHint}
              </p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="verif-status" className="block text-xs font-bold text-[var(--text-primary)]">
              Advocate verdict
            </label>
            <select
              id="verif-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as 'green' | 'amber' | 'red')}
              disabled={!isLegalReviewer}
              className="mt-1 min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-bold disabled:opacity-60"
            >
              <option value="green">Green — Clear to proceed</option>
              <option value="amber">Amber — Watch-outs noted</option>
              <option value="red">Red — High risk (requires buyer ack)</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="verif-notes" className="block text-xs font-bold text-[var(--text-primary)]">
              Licensed advocate sign-off opinion
            </label>
            <textarea
              id="verif-notes"
              rows={3}
              disabled={!isLegalReviewer}
              value={advocateNotes}
              onChange={(e) => setAdvocateNotes(e.target.value)}
              placeholder="Summarize title clarity, MahaRERA check, DP/zoning risks, and conditions before booking..."
              className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-2.5 text-sm disabled:opacity-60"
            />
          </div>
        </div>

        {isLegalReviewer ? (
          <Button type="submit" disabled={submitting}>
            <ShieldCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {submitting ? 'Signing off...' : 'Sign off & publish to buyer'}
          </Button>
        ) : (
          <p className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] p-3 text-xs text-[var(--text-secondary)]">
            Sign-off is strictly restricted to accounts with the <strong>legal_reviewer</strong> staff role. Coordinate with a licensed advocate on your team to publish this gate.
          </p>
        )}
      </form>
    </Card>
  )
}
