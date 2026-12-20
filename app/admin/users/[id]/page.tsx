'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import {
  ArrowLeft,
  Building2,
  Heart,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Target,
  User,
  Wallet,
} from 'lucide-react'
import { adminFetch } from '@/lib/admin-fetch'
import { formatIndianPrice } from '@/lib/utils'
import PageLoader from '@/components/ui/PageLoader'

type UserProfile = {
  id: string
  display_name?: string | null
  email?: string | null
  phone?: string | null
  city?: string | null
  onboarding_complete?: boolean | null
  created_at?: string | null
  last_active?: string | null
}

type Intent = {
  city?: string | null
  work_location?: string | null
  purpose?: string | null
  timeline?: string | null
  budget_min?: number | null
  budget_max?: number | null
  bhk_types?: string[] | null
  updated_at?: string | null
}

type Lead = {
  id: string
  name: string
  phone?: string | null
  email?: string | null
  status?: string | null
  created_at?: string | null
  next_follow_up_at?: string | null
  project?: { name?: string; slug?: string } | null
}

type Saved = {
  project_id: string
  saved_at?: string | null
  project?: { name?: string; slug?: string; location?: string; city?: string } | null
}

type Detail = {
  user: UserProfile
  intent: Intent | null
  leads: Lead[]
  saved: Saved[]
  picks: { curated: number; rejected: number; updatedAt?: string | null } | null
  chats: number
}

const date = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

const budget = (intent: Intent | null) => {
  if (!intent || (intent.budget_min == null && intent.budget_max == null)) return 'Not set'
  const min = intent.budget_min != null ? formatIndianPrice(Number(intent.budget_min), 0) : '—'
  const max = intent.budget_max != null ? formatIndianPrice(Number(intent.budget_max), 0) : 'Open'
  return `${min} – ${max}`
}

const statusClass: Record<string, string> = {
  new: 'bg-blue-50 text-blue-700',
  contacted: 'bg-amber-50 text-amber-700',
  site_visit_scheduled: 'bg-purple-50 text-purple-700',
  site_visit_done: 'bg-purple-50 text-purple-700',
  qualified: 'bg-teal-50 text-teal-700',
  negotiating: 'bg-orange-50 text-orange-700',
  closed_won: 'bg-green-50 text-green-700',
  closed_lost: 'bg-gray-100 text-gray-600',
  rejected: 'bg-red-50 text-red-700',
}

export default function AdminUserDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [data, setData] = useState<Detail | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    adminFetch(`/api/admin/users/${id}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(json.error || 'Could not load this user')
        if (!cancelled) setData(json as Detail)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load this user')
      })
    return () => {
      cancelled = true
    }
  }, [id])

  if (error) {
    return (
      <div className="space-y-4">
        <Link href="/admin/users" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--primary-strong)] hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to users
        </Link>
        <p className="text-sm font-semibold text-[var(--danger)]">{error}</p>
      </div>
    )
  }

  if (!data) return <PageLoader />

  const { user, intent, leads, saved, picks, chats } = data

  return (
    <div className="max-w-5xl space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <Link href="/admin/users" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--primary-strong)] hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to users
        </Link>
        <h1
          className="mt-2 text-2xl font-bold text-[var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {user.display_name || 'Unnamed user'}
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          {user.onboarding_complete ? 'Onboarding complete' : 'Onboarding incomplete'} · joined <span className="font-mono">{date(user.created_at)}</span>
        </p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <h2 className="text-xs font-semibold text-[var(--text-secondary)]">Contact</h2>
          <p className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
            <Mail className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            {user.email || 'No email'}
          </p>
          <p className="flex items-center gap-2 font-mono text-sm text-[var(--text-primary)]">
            <Phone className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            {user.phone || 'No phone'}
          </p>
          <p className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
            <MapPin className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            {user.city || intent?.city || 'No city'}
          </p>
        </div>

        <div className="space-y-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
          <h2 className="text-xs font-semibold text-[var(--text-secondary)]">Engagement</h2>
          <p className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
            <Target className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            <span className="font-mono font-semibold">{leads.length}</span> lead{leads.length === 1 ? '' : 's'}
          </p>
          <p className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
            <Heart className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            <span className="font-mono font-semibold">{saved.length}</span> saved project{saved.length === 1 ? '' : 's'}
          </p>
          <p className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
            <MessageSquare className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            <span className="font-mono font-semibold">{chats}</span> AI chat message{chats === 1 ? '' : 's'}
          </p>
          <p className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
            <Wallet className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            {picks ? `${picks.curated} dashboard pick${picks.curated === 1 ? '' : 's'}` : 'No dashboard picks'}
          </p>
        </div>
      </section>

      <section className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="text-xs font-semibold text-[var(--text-secondary)]">Preferences</h2>
        {intent ? (
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div><dt className="text-xs text-[var(--text-muted)]">Purpose</dt><dd className="font-semibold capitalize">{intent.purpose || '-'}</dd></div>
            <div><dt className="text-xs text-[var(--text-muted)]">Timeline</dt><dd className="font-semibold capitalize">{(intent.timeline || '-').replace(/_/g, ' ')}</dd></div>
            <div><dt className="text-xs text-[var(--text-muted)]">Budget</dt><dd className="font-mono font-semibold">{budget(intent)}</dd></div>
            <div><dt className="text-xs text-[var(--text-muted)]">City</dt><dd className="font-semibold">{intent.city || '-'}</dd></div>
            <div><dt className="text-xs text-[var(--text-muted)]">Work location</dt><dd className="font-semibold">{intent.work_location || '-'}</dd></div>
            <div><dt className="text-xs text-[var(--text-muted)]">BHK</dt><dd className="font-mono font-semibold">{(intent.bhk_types ?? []).join(', ') || '-'}</dd></div>
            <div className="sm:col-span-2 lg:col-span-3">
              <dt className="text-xs text-[var(--text-muted)]">Last updated</dt>
              <dd className="font-mono font-semibold">{date(intent.updated_at)}</dd>
            </div>
          </dl>
        ) : (
          <p className="mt-2 flex items-center gap-2 text-sm text-[var(--text-muted)]">
            <User className="h-4 w-4" aria-hidden="true" /> This user has not completed onboarding.
          </p>
        )}
      </section>

      <section className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        <h2 className="border-b border-[var(--border)] bg-[var(--surface-raised)]/40 px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]">
          Leads
        </h2>
        {leads.length === 0 ? (
          <p className="px-4 py-6 text-sm text-[var(--text-muted)]">No leads linked to this user yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--surface-raised)]">
                <tr>
                  {['Project', 'Status', 'Created', 'Next follow-up', 'Contact'].map((heading) => (
                    <th key={heading} className="px-4 py-2.5 text-xs font-semibold text-[var(--text-secondary)]">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {leads.map((lead) => (
                  <tr key={lead.id}>
                    <td className="px-4 py-3">
                      {lead.project?.slug ? (
                        <Link href={`/admin/leads?q=${encodeURIComponent(lead.name)}`} className="font-semibold text-[var(--text-primary)] hover:text-[var(--primary-strong)]">
                          {lead.project.name || 'Project'}
                        </Link>
                      ) : (
                        <span className="text-[var(--text-muted)]">No project</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-[var(--radius-xs)] px-2 py-0.5 text-xs font-semibold capitalize ${statusClass[lead.status ?? ''] ?? 'bg-[var(--surface-raised)] text-[var(--text-secondary)]'}`}>
                        {(lead.status || 'unknown').replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-secondary)]">{date(lead.created_at)}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-secondary)]">{date(lead.next_follow_up_at)}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-secondary)]">{lead.phone || lead.email || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        <h2 className="border-b border-[var(--border)] bg-[var(--surface-raised)]/40 px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]">
          Saved projects
        </h2>
        {saved.length === 0 ? (
          <p className="px-4 py-6 text-sm text-[var(--text-muted)]">No saved projects.</p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {saved.map((item) => (
              <li key={item.project_id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 truncate font-semibold text-[var(--text-primary)]">
                    <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    {item.project?.name || 'Project removed'}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {[item.project?.location, item.project?.city].filter(Boolean).join(', ') || '-'}
                  </p>
                </div>
                <span className="shrink-0 font-mono text-xs text-[var(--text-muted)]">{date(item.saved_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
