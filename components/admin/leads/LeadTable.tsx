'use client'

import { Building2, CalendarDays, Landmark, MapPin } from 'lucide-react'
import { formatINR } from '@/lib/finance-calculations'
import DataTable from '@/components/admin/ui/DataTable'
import type { Column } from '@/components/admin/ui/DataTable'
import StatusBadge from '@/components/admin/ui/StatusBadge'
import { AdvisorAvatar, IntentBadge, SlaBadge } from '@/components/admin/leads/shared'
import {
  formatPhone,
  isOverdue,
  nextFollowUpTone,
} from '@/lib/lead-format'
import { relativeTime } from '@/lib/lead-sla'
import type { AdminLead } from '@/types/admin-lead'

const TONE_CLASS = {
  danger: 'text-[var(--danger)]',
  warning: 'text-[var(--warning)]',
  muted: 'text-[var(--text-muted)]',
}

export default function LeadTable({
  leads,
  loading,
  selectedIds,
  onToggleRow,
  onToggleAll,
  onOpen,
  emptyState,
}: {
  leads: AdminLead[]
  loading: boolean
  selectedIds: Set<string>
  onToggleRow: (id: string) => void
  onToggleAll: (checked: boolean) => void
  onOpen: (lead: AdminLead) => void
  emptyState: React.ReactNode
}) {
  const columns: Column<AdminLead>[] = [
    {
      key: 'lead',
      header: 'Lead',
      render: (lead) => (
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpen(lead)}
              className="truncate text-left font-bold text-[var(--text-primary)] transition-colors duration-150 hover:text-[var(--primary-strong)]"
            >
              {lead.name}
            </button>
            <IntentBadge intent={lead.intent_label} score={lead.intent_score} />
          </div>
          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[var(--text-muted)]">
            <Building2 className="h-3 w-3 shrink-0" aria-hidden="true" />
            {lead.projects?.name ?? 'Project not chosen'}
            {lead.projects?.city && (
              <>
                <span aria-hidden="true">·</span>
                <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                {lead.projects.city}
              </>
            )}
          </p>
          {(lead.requested_loan_amount || lead.loan_products?.banks?.name || lead.chosen_bank) && (
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs font-medium text-[var(--text-secondary)]">
              <Landmark className="h-3 w-3 shrink-0 text-[var(--primary-strong)]" aria-hidden="true" />
              {lead.loan_products?.banks?.name || lead.chosen_bank || 'Loan enquiry'}
              {lead.requested_loan_amount ? ` · ${formatINR(lead.requested_loan_amount)}` : ''}
            </p>
          )}
          <a
            href={lead.phone ? `tel:+91${lead.phone.replace(/\D/g, '').slice(-10)}` : undefined}
            className="mt-0.5 inline-block font-mono text-xs font-semibold text-[var(--primary-strong)] hover:underline"
          >
            {formatPhone(lead.phone)}
          </a>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (lead) => <StatusBadge kind="lead" value={lead.status} />,
    },
    {
      key: 'follow_up',
      header: 'Next follow-up',
      render: (lead) => {
        const tone = nextFollowUpTone(lead.next_follow_up_at)
        return (
          <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-bold ${TONE_CLASS[tone]}`}>
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            {lead.next_follow_up_at ? relativeTime(lead.next_follow_up_at) : 'Not set'}
          </span>
        )
      },
    },
    {
      key: 'sla',
      header: 'First contact',
      render: (lead) => <SlaBadge lead={lead} />,
    },
    {
      key: 'advisor',
      header: 'Advisor',
      render: (lead) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap text-xs font-semibold text-[var(--text-secondary)]">
          <AdvisorAvatar name={lead.advisors?.name} />
          {lead.advisors?.name ?? 'Unassigned'}
        </span>
      ),
    },
    {
      key: 'last_contact',
      header: 'Last contact',
      render: (lead) => (
        <span className={`whitespace-nowrap text-xs font-semibold ${isOverdue(lead.next_follow_up_at) ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]'}`}>
          {lead.last_contacted_at ? relativeTime(lead.last_contacted_at) : 'Never'}
        </span>
      ),
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={leads}
      getRowId={(lead) => lead.id}
      selectable
      selectedIds={selectedIds}
      onToggleRow={onToggleRow}
      onToggleAll={onToggleAll}
      onRowClick={onOpen}
      loading={loading}
      emptyState={emptyState}
      skeletonRows={6}
      renderCard={(lead) => (
        <div className="space-y-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <IntentBadge intent={lead.intent_label} score={lead.intent_score} />
            <StatusBadge kind="lead" value={lead.status} />
          </div>
          <div>
            <p className="font-bold text-[var(--text-primary)]">{lead.name}</p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {lead.projects?.name ?? 'Project not chosen'}{lead.projects?.city ? ` · ${lead.projects.city}` : ''}
            </p>
            {(lead.requested_loan_amount || lead.loan_products?.banks?.name || lead.chosen_bank) && (
              <p className="mt-0.5 text-xs font-medium text-[var(--text-secondary)]">
                {lead.loan_products?.banks?.name || lead.chosen_bank || 'Loan enquiry'}
                {lead.requested_loan_amount ? ` · ${formatINR(lead.requested_loan_amount)}` : ''}
              </p>
            )}
          </div>
          <a
            href={lead.phone ? `tel:+91${lead.phone.replace(/\D/g, '').slice(-10)}` : undefined}
            className="inline-block min-h-11 font-mono text-sm font-semibold text-[var(--primary-strong)]"
          >
            {formatPhone(lead.phone)}
          </a>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className={`inline-flex items-center gap-1 font-bold ${TONE_CLASS[nextFollowUpTone(lead.next_follow_up_at)]}`}>
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              {lead.next_follow_up_at ? relativeTime(lead.next_follow_up_at) : 'No follow-up'}
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-muted)]">
              <AdvisorAvatar name={lead.advisors?.name} />
              {lead.advisors?.name ?? 'Unassigned'}
            </span>
          </div>
        </div>
      )}
    />
  )
}
