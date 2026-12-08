'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Bell, CheckCircle2, FileText, Home, Plus, Scale } from 'lucide-react'
import Card from '@/components/ui/Card'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import { formatINR } from '@/lib/finance-calculations'
import { isFeatureEnabled } from '@/lib/feature-flags'

interface CaseDocument {
  id: string
  category: string
  title: string
  notes: string | null
  created_at: string
}

interface CaseNegotiation {
  id: string
  project_name: string
  quoted_price: number
  target_price: number | null
  benchmark_median: number | null
  status: string
  notes: string | null
}

interface CaseMilestone {
  id: string
  title: string
  stage_label: string
  due_date: string | null
  completed_at: string | null
}

interface WorkflowsPayload {
  documents: CaseDocument[]
  negotiations: CaseNegotiation[]
  milestones: CaseMilestone[]
}

const DEFAULT_SNAGGING_BY_TYPE: Record<'flat' | 'house' | 'land', string[]> = {
  flat: [
    'Carpet area measurement matches registered agreement',
    'Waterproofing & bathroom slope drainage check',
    'Electrical load, MCB tripping & earthing test',
    'Window alignment, glass sealing & balcony railing height',
  ],
  house: [
    'Roof slab waterproofing & rainwater harvesting outlet',
    'Overhead tank plumbing pressure & septic/sewer hookup',
    'Compound wall boundary alignment & gate clearance',
    'Electrical panel & inverter wiring test',
  ],
  land: [
    'Physical corner boundary stones match government demarcation map',
    'Motorable approach road width verified on site',
    'Electricity pole & water pipeline distance confirmed',
    'Stormwater drainage & flood-line elevation verified',
  ],
}

async function fetchWorkflows(caseId: string): Promise<WorkflowsPayload> {
  const res = await fetch(`/api/cases/${caseId}/workflows`, { cache: 'no-store' })
  if (!res.ok) throw new Error('Could not load case workflows')
  return (await res.json()) as WorkflowsPayload
}

export function CaseDocumentsPanel({ caseId }: { caseId: string }) {
  const [docs, setDocs] = useState<CaseDocument[]>([])
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<'rera' | 'title' | 'agreement' | 'cost_sheet' | 'sanction' | 'verification' | 'other'>('cost_sheet')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    fetchWorkflows(caseId)
      .then((d) => {
        if (active) setDocs(d.documents)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [caseId])

  const addDoc = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    setSaving(true)
    try {
      const res = await fetch(`/api/cases/${caseId}/workflows`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'document', category, title: title.trim() }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(json?.error ?? 'Could not add document entry')
        return
      }
      setDocs((prev) => [json.document, ...prev])
      setTitle('')
      toast.success('Document logged in vault')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card padding="lg" className="space-y-4">
      <div>
        <h2 className="text-base font-extrabold text-[var(--text-primary)]">Document Vault</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Keep RERA certificates, cost sheets, bank sanctions, and signed legal opinions indexed in one private vault.
        </p>
      </div>

      <form onSubmit={(e) => void addDoc(e)} className="flex flex-wrap gap-2">
        <select
          aria-label="Document category"
          value={category}
          onChange={(e) => setCategory(e.target.value as typeof category)}
          className="min-h-10 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-bold"
        >
          <option value="cost_sheet">Cost sheet</option>
          <option value="rera">MahaRERA</option>
          <option value="title">Title / 7-12</option>
          <option value="agreement">Draft agreement</option>
          <option value="sanction">Loan sanction</option>
          <option value="verification">Advocate opinion</option>
          <option value="other">Other</option>
        </select>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Document label (e.g. Tower B 3BHK Cost Sheet)"
          className="min-h-10 flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
        />
        <Button type="submit" size="sm" disabled={saving || !title.trim()}>
          <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
          Add
        </Button>
      </form>

      {docs.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">No documents logged yet.</p>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {docs.map((doc) => (
            <li key={doc.id} className="flex items-center justify-between py-2.5 text-sm">
              <span className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                <FileText className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                {doc.title}
              </span>
              <Badge tone="neutral">{doc.category.replace('_', ' ')}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function CaseNegotiationPanel({ caseId }: { caseId: string }) {
  const [rows, setRows] = useState<CaseNegotiation[]>([])
  const [projectName, setProjectName] = useState('')
  const [quoted, setQuoted] = useState('')
  const [benchmark, setBenchmark] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    fetchWorkflows(caseId)
      .then((d) => {
        if (active) setRows(d.negotiations)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [caseId])

  const addQuote = async (e: React.FormEvent) => {
    e.preventDefault()
    const quotedNum = Number(quoted)
    const benchNum = benchmark ? Number(benchmark) : undefined
    if (!projectName.trim() || !Number.isFinite(quotedNum) || quotedNum <= 0) return

    setSaving(true)
    try {
      const res = await fetch(`/api/cases/${caseId}/workflows`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'negotiation',
          project_id: projectName.trim().toLowerCase().replace(/\s+/g, '-'),
          project_name: projectName.trim(),
          quoted_price: quotedNum,
          benchmark_median: benchNum,
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(json?.error ?? 'Could not save quote')
        return
      }
      setRows((prev) => [json.negotiation, ...prev])
      setProjectName('')
      setQuoted('')
      setBenchmark('')
      toast.success('Quote added to negotiation tracker')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card padding="lg" className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-base font-extrabold text-[var(--text-primary)]">
          <Scale className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
          Negotiation & Benchmark Tracker
        </h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Log all-inclusive developer quotes against locality benchmarks so you negotiate with evidence before booking.
        </p>
      </div>

      <form onSubmit={(e) => void addQuote(e)} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
        <input
          type="text"
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          placeholder="Project name"
          className="min-h-10 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
        />
        <input
          type="number"
          value={quoted}
          onChange={(e) => setQuoted(e.target.value)}
          placeholder="Quoted INR (e.g. 12500000)"
          className="min-h-10 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
        />
        <input
          type="number"
          value={benchmark}
          onChange={(e) => setBenchmark(e.target.value)}
          placeholder="Benchmark INR (optional)"
          className="min-h-10 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
        />
        <Button type="submit" size="sm" disabled={saving || !projectName.trim() || !quoted}>
          Log quote
        </Button>
      </form>

      {rows.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">No quotes logged yet.</p>
      ) : (
        <div className="space-y-2.5">
          {rows.map((r) => {
            const deltaPct =
              r.benchmark_median && r.benchmark_median > 0
                ? Math.round(((r.quoted_price - r.benchmark_median) / r.benchmark_median) * 100)
                : null
            return (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] p-3 text-sm"
              >
                <div>
                  <p className="font-bold text-[var(--text-primary)]">{r.project_name}</p>
                  <p className="text-xs tabular-nums text-[var(--text-secondary)]">
                    Quoted: {formatINR(r.quoted_price)}
                    {r.benchmark_median ? ` · Benchmark: ${formatINR(r.benchmark_median)}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {deltaPct !== null && (
                    <Badge tone={deltaPct > 5 ? 'warning' : 'success'}>
                      {deltaPct > 0 ? `+${deltaPct}% vs median` : `${deltaPct}% vs median`}
                    </Badge>
                  )}
                  <Badge tone="neutral">{r.status}</Badge>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}

export function CaseTrackingPanel({
  caseId,
  propertyType,
}: {
  caseId: string
  propertyType: 'flat' | 'house' | 'land'
}) {
  const [milestones, setMilestones] = useState<CaseMilestone[]>([])
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({})
  const [milestoneTitle, setMilestoneTitle] = useState('')
  const [saving, setSaving] = useState(false)

  const showNearbyWorks = isFeatureEnabled('nearby_works_alerts')
  const showAfterSale = isFeatureEnabled('after_sale_hub')

  useEffect(() => {
    let active = true
    fetchWorkflows(caseId)
      .then((d) => {
        if (active) setMilestones(d.milestones)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [caseId])

  const addMilestone = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!milestoneTitle.trim()) return
    setSaving(true)
    try {
      const res = await fetch(`/api/cases/${caseId}/workflows`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'milestone', title: milestoneTitle.trim() }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(json?.error ?? 'Could not add milestone')
        return
      }
      setMilestones((prev) => [...prev, json.milestone])
      setMilestoneTitle('')
      toast.success('Milestone added')
    } finally {
      setSaving(false)
    }
  }

  const snaggingItems = DEFAULT_SNAGGING_BY_TYPE[propertyType]

  return (
    <div className="space-y-6">
      <Card padding="lg" className="space-y-4">
        <div>
          <h2 className="text-base font-extrabold text-[var(--text-primary)]">Post-Booking Milestones</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Track construction demand letters, MahaRERA quarterly updates, registration, and possession dates.
          </p>
        </div>

        <form onSubmit={(e) => void addMilestone(e)} className="flex gap-2">
          <input
            type="text"
            value={milestoneTitle}
            onChange={(e) => setMilestoneTitle(e.target.value)}
            placeholder="Add milestone (e.g. Agreement registration at Haveli Sub-Registrar)"
            className="min-h-10 flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm"
          />
          <Button type="submit" size="sm" disabled={saving || !milestoneTitle.trim()}>
            Add
          </Button>
        </form>

        {milestones.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No milestones added yet.</p>
        ) : (
          <ul className="space-y-2">
            {milestones.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border)] px-3.5 py-2.5 text-sm"
              >
                <span className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                  <CheckCircle2 className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                  {m.title}
                </span>
                <Badge tone={m.completed_at ? 'success' : 'neutral'}>
                  {m.completed_at ? 'Done' : m.stage_label}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card padding="lg" className="space-y-3">
        <h2 className="text-base font-extrabold text-[var(--text-primary)]">
          Pre-Handover Snagging Checklist ({propertyType.toUpperCase()})
        </h2>
        <div className="space-y-2">
          {snaggingItems.map((item, idx) => (
            <label
              key={item}
              className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-xs)] border border-[var(--border)] p-3 text-sm text-[var(--text-primary)]"
            >
              <input
                type="checkbox"
                checked={Boolean(checkedItems[idx])}
                onChange={(e) => setCheckedItems((prev) => ({ ...prev, [idx]: e.target.checked }))}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              <span className={checkedItems[idx] ? 'line-through text-[var(--text-muted)]' : ''}>{item}</span>
            </label>
          ))}
        </div>
      </Card>

      {showNearbyWorks && (
        <Card padding="md" className="border-[var(--primary)]/20 bg-[#FFF1EC]/30">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--primary)]">
            <Bell className="h-4 w-4" aria-hidden="true" />
            Nearby Infrastructure & Civic Works Alerts
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Subscribed to PMC / PMRDA DP road, Metro corridor, and civic works bulletins around your shortlisted locality.
          </p>
        </Card>
      )}

      {showAfterSale && (
        <Card padding="md">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
            <Home className="h-4 w-4" aria-hidden="true" />
            After-Sale & Handover Hub
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Keep property tax mutation, electricity meter transfer, society share certificate, and defect-liability reminders on track after possession.
          </p>
        </Card>
      )}
    </div>
  )
}
