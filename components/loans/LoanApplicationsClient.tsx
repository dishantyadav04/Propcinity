'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { Lock, LogIn, ShieldCheck } from 'lucide-react'
import { storage, STORAGE_KEYS } from '@/lib/storage'
import LoanApplicationTracker from '@/components/loans/LoanApplicationTracker'
import LoanDocumentChecklist from '@/components/loans/LoanDocumentChecklist'
import type { LoanApplicationRecord, LoanDocumentItem } from '@/components/loans/aggregator-types'

const BASE_DOC_ITEMS: Omit<LoanDocumentItem, 'status'>[] = [
  {
    id: 'kyc_id_address',
    category: 'Identity & Address',
    title: 'Government photo ID & current address proof',
    description:
      'Keep a valid identity and address proof ready to share directly with the lender (do not type Aadhaar or PAN numbers here).',
    required: true,
  },
  {
    id: 'income_slips_itr',
    category: 'Income & Banking',
    title: 'Latest 3 months salary slips / 2-3 years ITR',
    description:
      'Salaried applicants: 3 months slips + Form 16. Self-employed: 3 years ITR with financials.',
    required: true,
  },
  {
    id: 'bank_statements_6m',
    category: 'Income & Banking',
    title: 'Last 6 months primary bank statements',
    description:
      'PDF statements showing salary credits or business inflows and existing EMI debits.',
    required: true,
  },
  {
    id: 'property_agreement_rera',
    category: 'Property & Legal',
    title: 'Allotment letter / Agreement to Sale & RERA number',
    description:
      'Builder allotment letter, payment schedule, and MahaRERA registration details for legal & technical valuation.',
    required: true,
  },
  {
    id: 'existing_loan_soa',
    category: 'Obligations (if applicable)',
    title: 'Existing loan statements (if any active EMIs)',
    description: 'Helps the lender confirm accurate FOIR eligibility during underwriting.',
    required: false,
  },
]

const EMPTY_READY_IDS: string[] = []
const readyDocListeners = new Set<() => void>()
let cachedReadyRaw: string | null = null
let cachedReadyIds: string[] = EMPTY_READY_IDS

function subscribeReadyDocs(callback: () => void): () => void {
  readyDocListeners.add(callback)
  return () => {
    readyDocListeners.delete(callback)
  }
}

function getReadyDocsSnapshot(): string[] {
  if (typeof window === 'undefined') return EMPTY_READY_IDS
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.LOAN_DOCS_CHECKED)
    if (raw === cachedReadyRaw) return cachedReadyIds
    cachedReadyRaw = raw
    const parsed = storage.get<string[]>(STORAGE_KEYS.LOAN_DOCS_CHECKED, [])
    cachedReadyIds = Array.isArray(parsed) ? parsed : EMPTY_READY_IDS
    return cachedReadyIds
  } catch {
    return EMPTY_READY_IDS
  }
}

function getReadyDocsServerSnapshot(): string[] {
  return EMPTY_READY_IDS
}

export default function LoanApplicationsClient() {
  const [applications, setApplications] = useState<LoanApplicationRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [unauthenticated, setUnauthenticated] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const readyDocIds = useSyncExternalStore(
    subscribeReadyDocs,
    getReadyDocsSnapshot,
    getReadyDocsServerSnapshot,
  )

  const fetchApplications = useCallback(async () => {
    const res = await fetch('/api/loans/applications', { cache: 'no-store' })
    if (res.status === 401) {
      return { unauthenticated: true as const, applications: [] as LoanApplicationRecord[] }
    }
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(typeof data.error === 'string' ? data.error : 'Failed to load applications')
    }
    return {
      unauthenticated: false as const,
      applications: Array.isArray(data.applications) ? (data.applications as LoanApplicationRecord[]) : [],
    }
  }, [])

  const loadApplications = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchApplications()
      setUnauthenticated(result.unauthenticated)
      setApplications(result.applications)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your applications')
    } finally {
      setLoading(false)
    }
  }, [fetchApplications])

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const result = await fetchApplications()
        if (!active) return
        setUnauthenticated(result.unauthenticated)
        setApplications(result.applications)
        setError(null)
      } catch (err) {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Unable to load your applications')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [fetchApplications])

  const handleToggleReady = (id: string) => {
    const prev = getReadyDocsSnapshot()
    const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    storage.set(STORAGE_KEYS.LOAN_DOCS_CHECKED, next)
    cachedReadyRaw = null
    readyDocListeners.forEach((listener) => listener())
  }

  const docItems: LoanDocumentItem[] = BASE_DOC_ITEMS.map((item) => ({
    ...item,
    status: readyDocIds.includes(item.id) ? 'ready' : 'not_started',
  }))

  return (
    <div className="space-y-8">
      {unauthenticated && !loading ? (
        <section
          aria-labelledby="tracker-signin-heading"
          className="mx-auto max-w-lg space-y-4 rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center"
        >
          <Lock className="mx-auto h-8 w-8 text-[var(--primary-strong)]" aria-hidden="true" />
          <div className="space-y-1.5">
            <h2
              id="tracker-signin-heading"
              className="text-base font-bold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Sign in to track your applications
            </h2>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              For your privacy, application tracking is matched strictly to your signed-in account and never looked up by phone number. If you submitted as a guest, keep your confirmation reference number handy when our advisor contacts you.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              href="/auth/signin?next=/loans/applications"
              className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-5 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)]"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Sign in to view tracker
            </Link>
            <Link
              href="/loans/apply"
              className="inline-flex min-h-11 items-center rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              Check offers &amp; apply
            </Link>
          </div>

          <p className="inline-flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
            Protected by account-scoped server access.
          </p>
        </section>
      ) : (
        <LoanApplicationTracker
          applications={applications}
          loading={loading}
          error={error}
          onRetry={loadApplications}
        />
      )}

      <LoanDocumentChecklist
        items={docItems}
        uploadsEnabled={false}
        onToggleReady={handleToggleReady}
      />
    </div>
  )
}
