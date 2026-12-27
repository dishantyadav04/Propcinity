'use client'

import { useState } from 'react'
import {
  Briefcase,
  Check,
  CheckCircle2,
  ClipboardCopy,
  FileText,
  Milestone,
  UserCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import type { EmploymentType } from '@/lib/finance-engine'
import { formatINR } from '@/lib/finance-calculations'
import { DEFAULT_LOAN_DOC_CHECKLIST, type SiteLoanDocChecklist } from '@/lib/site-settings-defaults'

interface DocItem {
  id: string
  group: string
  label: string
}

const BASE_KYC_DOCS: DocItem[] = [
  { id: 'pan_aadhaar', group: 'Identity & KYC', label: 'PAN card & Aadhaar / Passport' },
  { id: 'photos_addr', group: 'Identity & KYC', label: 'Passport photos & current address proof' },
]

const SALARIED_DOCS: DocItem[] = [
  { id: 'salary_slips', group: 'Income & Banking', label: 'Last 3 months salary slips' },
  { id: 'form16_itr', group: 'Income & Banking', label: 'Latest Form 16 & last 2 years ITR' },
  { id: 'bank_stmt_6m', group: 'Income & Banking', label: 'Last 6 months salary account statements' },
]

const SELF_EMPLOYED_DOCS: DocItem[] = [
  { id: 'gst_biz', group: 'Business & Income', label: 'GST / Shop Act / 3+ yr business continuity proof' },
  { id: 'itr_ca_3y', group: 'Business & Income', label: 'Last 3 years ITR + CA-certified P&L & Balance Sheet' },
  { id: 'bank_stmt_12m', group: 'Business & Income', label: 'Last 12 months personal & business bank statements' },
]

const PROPERTY_UC_DOCS: DocItem[] = [
  { id: 'allotment', group: 'Property & MahaRERA', label: 'Allotment letter / Draft Agreement to Sale & payment schedule' },
  { id: 'rera_cc', group: 'Property & MahaRERA', label: 'MahaRERA registration number, Commencement Certificate (CC) & Builder NOC' },
]

const PROPERTY_RTM_DOCS: DocItem[] = [
  { id: 'sale_deed', group: 'Property & MahaRERA', label: 'Agreement to Sale / Chain of Title deeds' },
  { id: 'oc_society', group: 'Property & MahaRERA', label: 'Occupancy Certificate (OC) & Society / Builder NOC' },
]

const SANCTION_STAGES = [
  {
    step: '01',
    title: 'Profile & Bank Shortlist',
    time: 'Day 1',
    detail: 'Lock 1-2 lenders matching your CIBIL, FOIR, and project approval list before submitting formal applications (prevents multiple hard CIBIL inquiries).',
  },
  {
    step: '02',
    title: 'Document Login & Processing Fee',
    time: 'Day 2-3',
    detail: 'Submit KYC, income proofs, and bank statements. Login fee is typically Rs 5,000 - Rs 11,800 (adjusted in processing fee).',
  },
  {
    step: '03',
    title: 'Credit Underwriting & Sanction Letter',
    time: 'Day 4-7',
    detail: 'Bank verifies CIBIL, FOIR, and employer/business profile and issues your in-principle Sanction Letter (valid 3-6 months).',
  },
  {
    step: '04',
    title: 'Legal (MahaRERA) & Technical Valuation',
    time: 'Day 8-12',
    detail: 'Empaneled lawyer checks title chain, RERA expiry, and litigation; engineer verifies carpet area and construction stage.',
  },
  {
    step: '05',
    title: 'MODT Registration & Disbursement',
    time: 'Day 13-15',
    detail: 'Execute loan agreement & Maharashtra MODT (0.3% stamp duty on loan). Bank releases disbursement cheque/RTGS per builder demand letter.',
  },
] as const

interface SanctionReadinessPanelProps {
  employment: EmploymentType
  onEmploymentChange: (emp: EmploymentType) => void
  hasCoApplicant: boolean
  checkedIds: string[]
  onToggleDoc: (id: string) => void
  loanAmount: number
  eligibleLoan: number
  selectedBankName: string | null
  selectedRatePct: number | null
  checklist?: SiteLoanDocChecklist
}

export default function SanctionReadinessPanel({
  employment,
  onEmploymentChange,
  hasCoApplicant,
  checkedIds,
  onToggleDoc,
  loanAmount,
  eligibleLoan,
  selectedBankName,
  selectedRatePct,
  checklist = DEFAULT_LOAN_DOC_CHECKLIST,
}: SanctionReadinessPanelProps) {
  const [propertyStage, setPropertyStage] = useState<'uc' | 'rtm'>('uc')
  const [copied, setCopied] = useState(false)

  const docs: DocItem[] = [
    ...(checklist.baseKyc.length > 0 ? checklist.baseKyc : BASE_KYC_DOCS),
    ...(employment === 'salaried'
      ? checklist.salaried.length > 0 ? checklist.salaried : SALARIED_DOCS
      : checklist.selfEmployed.length > 0 ? checklist.selfEmployed : SELF_EMPLOYED_DOCS),
    ...(hasCoApplicant
      ? [{ id: 'co_app_kyc_inc', group: 'Co-Applicant', label: 'Co-applicant KYC, income proof & 6m bank statements' }]
      : []),
    ...(propertyStage === 'uc'
      ? checklist.propertyUc.length > 0 ? checklist.propertyUc : PROPERTY_UC_DOCS
      : checklist.propertyRtm.length > 0 ? checklist.propertyRtm : PROPERTY_RTM_DOCS),
  ]

  const readyCount = docs.filter((d) => checkedIds.includes(d.id)).length
  const readinessPct = docs.length > 0 ? Math.round((readyCount / docs.length) * 100) : 0

  const groups = Array.from(new Set(docs.map((d) => d.group)))

  const handleCopyBrief = async () => {
    const lines = [
      'PROPCINITY HOME LOAN READINESS BRIEF',
      `Applicant: ${employment === 'salaried' ? 'Salaried' : 'Self-employed'}${hasCoApplicant ? ' (with Co-applicant)' : ''}`,
      `Property Type: ${propertyStage === 'uc' ? 'Under-Construction' : 'Ready-to-Move'}`,
      `Target Loan: ${formatINR(loanAmount)}`,
      `Estimated Eligible Loan: ${eligibleLoan > 0 ? formatINR(eligibleLoan) : 'Not entered'}`,
      selectedBankName ? `Preferred Lender: ${selectedBankName} (${selectedRatePct ?? '-'}% indicative)` : 'Preferred Lender: Not selected yet',
      `Document Readiness: ${readyCount}/${docs.length} (${readinessPct}%)`,
      `Pending Docs: ${
        docs
          .filter((d) => !checkedIds.includes(d.id))
          .map((d) => d.label)
          .join('; ') || 'All ready!'
      }`,
    ].join('\n')

    try {
      await navigator.clipboard.writeText(lines)
      setCopied(true)
      toast.success('Loan readiness brief copied to clipboard')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Could not copy automatically')
    }
  }

  return (
    <div className="space-y-4">
      {/* Interactive Document Vault */}
      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
              <h2
                className="text-base font-bold text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Sanction Document Readiness Vault
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Check off documents you already have. Progress is saved on this device.
            </p>
          </div>

          <button
            type="button"
            onClick={handleCopyBrief}
            className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[var(--success)]" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Brief copied' : 'Copy readiness brief'}</span>
          </button>
        </div>

        {/* Profile Switches + Progress Bar */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => onEmploymentChange('salaried')}
                className={`inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-[var(--radius-xs)] px-2.5 py-0.5 ${
                  employment === 'salaried' ? 'bg-[var(--surface-dark)] text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                <UserCheck className="h-3 w-3" aria-hidden="true" /> Salaried
              </button>
              <button
                type="button"
                onClick={() => onEmploymentChange('self_employed')}
                className={`inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-[var(--radius-xs)] px-2.5 py-0.5 ${
                  employment === 'self_employed' ? 'bg-[var(--surface-dark)] text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                <Briefcase className="h-3 w-3" aria-hidden="true" /> Self-employed
              </button>
            </div>

            <div className="inline-flex rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setPropertyStage('uc')}
                className={`min-h-7 cursor-pointer rounded-[var(--radius-xs)] px-2.5 py-0.5 ${
                  propertyStage === 'uc' ? 'bg-[var(--primary-strong)] text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                Under-Construction
              </button>
              <button
                type="button"
                onClick={() => setPropertyStage('rtm')}
                className={`min-h-7 cursor-pointer rounded-[var(--radius-xs)] px-2.5 py-0.5 ${
                  propertyStage === 'rtm' ? 'bg-[var(--primary-strong)] text-white' : 'text-[var(--text-secondary)]'
                }`}
              >
                Ready-to-Move
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="h-2 w-28 overflow-hidden rounded-full bg-[var(--surface-raised)]">
              <div
                className="h-full w-full origin-left bg-[var(--success)] transition-transform duration-200"
                style={{ transform: `scaleX(${readinessPct / 100})` }}
              />
            </div>
            <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
              {readyCount}/{docs.length} ({readinessPct}%)
            </span>
          </div>
        </div>

        {/* Checklist Grid */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {groups.map((group) => (
            <div
              key={group}
              className="space-y-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3.5"
            >
              <p className="text-xs font-bold text-[var(--text-primary)]">{group}</p>
              <div className="space-y-1.5">
                {docs
                  .filter((d) => d.group === group)
                  .map((doc) => {
                    const checked = checkedIds.includes(doc.id)
                    return (
                      <label
                        key={doc.id}
                        className="flex min-h-8 cursor-pointer items-start gap-2 rounded-[var(--radius-xs)] px-1.5 py-1 text-xs hover:bg-[var(--surface)]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggleDoc(doc.id)}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--primary-strong)]"
                        />
                        <span
                          className={
                            checked
                              ? 'text-[var(--text-muted)] line-through'
                              : 'font-medium text-[var(--text-primary)]'
                          }
                        >
                          {doc.label}
                        </span>
                      </label>
                    )
                  })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 5-Stage Indian Home Loan Sanction Roadmap */}
      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <Milestone className="h-4 w-4 text-[var(--primary-strong)]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            5-Stage Sanction to Disbursement Roadmap (Typical: 10-15 Working Days)
          </h3>
        </div>
        <ol className="space-y-2.5">
          {SANCTION_STAGES.map((stage) => (
            <li
              key={stage.step}
              className="flex items-start gap-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background)] p-3"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--surface-dark)] font-mono text-xs font-bold text-white">
                {stage.step}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[var(--text-primary)]">{stage.title}</p>
                  <span className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--primary-strong)]">
                    {stage.time}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{stage.detail}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-3 inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden="true" />
          Tip: Always apply to at most 1-2 shortlisted lenders at a time to protect your CIBIL score.
        </p>
      </div>
    </div>
  )
}
