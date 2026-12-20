'use client'

import { useCallback, useEffect, useState } from 'react'
import { Plus, Users } from 'lucide-react'
import { toast } from 'sonner'
import Modal from '@/components/admin/ui/Modal'
import PageLoader from '@/components/ui/PageLoader'
import { adminFetch } from '@/lib/admin-fetch'
import { formatPhone } from '@/lib/lead-format'
import type { Advisor } from '@/types/admin-lead'

type TeamMember = Advisor & {
  stats: { active: number; overdue: number; won: number; total: number }
}

const EMPTY_FORM = { name: '', phone: '', email: '' }

async function fetchTeam(): Promise<TeamMember[]> {
  const res = await adminFetch('/api/admin/team')
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Could not load the team')
  return data.team ?? []
}

export default function AdminTeamPage() {
  const [team, setTeam] = useState<TeamMember[] | null>(null)
  const [error, setError] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    try {
      setTeam(await fetchTeam())
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the team')
    }
  }, [])

  useEffect(() => {
    fetchTeam()
      .then((members) => setTeam(members))
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load the team'))
  }, [])

  const addAdvisor = async () => {
    if (form.name.trim().length < 2) {
      toast.error('Enter the advisor name')
      return
    }
    setSaving(true)
    try {
      const res = await adminFetch('/api/admin/advisors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone.trim() || null,
          email: form.email.trim() || null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not add advisor')
      toast.success('Advisor added')
      setAddOpen(false)
      setForm(EMPTY_FORM)
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add advisor')
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (advisor: TeamMember) => {
    setTogglingId(advisor.id)
    try {
      const res = await adminFetch('/api/admin/advisors', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: advisor.id, is_active: !advisor.is_active }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not update advisor')
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update advisor')
    } finally {
      setTogglingId(null)
    }
  }

  if (error) return <p className="text-sm font-semibold text-[var(--danger)]">{error}</p>
  if (!team) return <PageLoader />

  const activeCount = team.filter((member) => member.is_active).length
  const totalActiveLeads = team.reduce((sum, member) => sum + member.stats.active, 0)
  const totalOverdue = team.reduce((sum, member) => sum + member.stats.overdue, 0)

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
            Team
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            <span className="font-mono font-semibold text-[var(--text-primary)]">{activeCount}</span> active advisor{activeCount === 1 ? '' : 's'} · <span className="font-mono font-semibold text-[var(--text-primary)]">{totalActiveLeads}</span> active lead
            {totalActiveLeads === 1 ? '' : 's'} · <span className="font-mono font-semibold text-[var(--text-primary)]">{totalOverdue}</span> overdue follow-up{totalOverdue === 1 ? '' : 's'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add advisor
        </button>
      </div>

      {team.length === 0 ? (
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] py-16 text-center">
          <Users className="mx-auto h-10 w-10 text-[var(--text-muted)]" aria-hidden="true" />
          <p className="mt-3 font-bold text-[var(--text-primary)]">No advisors yet</p>
          <p className="text-sm text-[var(--text-muted)]">Add your first advisor to start assigning leads.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)]">
              <tr>
                {['Advisor', 'Contact', 'Status', 'Active leads', 'Overdue', 'Won', 'Total', 'Actions'].map((heading) => (
                  <th key={heading} className="px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {team.map((advisor) => (
                <tr key={advisor.id} className={advisor.is_active ? '' : 'bg-[var(--surface-raised)]/40'}>
                  <td className="px-4 py-3">
                    <p className="font-bold text-[var(--text-primary)]">{advisor.name}</p>
                  </td>
                  <td className="px-4 py-3 text-[var(--text-secondary)]">
                    <p className="font-mono text-xs">{formatPhone(advisor.phone)}</p>
                    {advisor.email && <p className="text-xs text-[var(--text-muted)]">{advisor.email}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-[var(--radius-xs)] px-2 py-0.5 text-xs font-semibold ${advisor.is_active ? 'bg-[var(--success-light)] text-[var(--success)]' : 'bg-[var(--surface-raised)] text-[var(--text-secondary)]'}`}>
                      {advisor.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold tabular-nums text-[var(--text-primary)]">{advisor.stats.active}</td>
                  <td className={`px-4 py-3 font-mono font-semibold tabular-nums ${advisor.stats.overdue > 0 ? 'text-[var(--danger)]' : 'text-[var(--text-secondary)]'}`}>
                    {advisor.stats.overdue}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-[var(--text-secondary)]">{advisor.stats.won}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-[var(--text-secondary)]">{advisor.stats.total}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleActive(advisor)}
                      disabled={togglingId === advisor.id}
                      className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-raised)] disabled:opacity-50"
                    >
                      {togglingId === advisor.id ? 'Saving...' : advisor.is_active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={addOpen}
        onClose={() => !saving && setAddOpen(false)}
        title="Add advisor"
        description="Advisors can be assigned leads and appear in the acting-as picker."
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              disabled={saving}
              className="h-10 rounded-[var(--radius-sm)] border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:bg-[var(--surface-raised)] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={addAdvisor}
              disabled={saving}
              className="h-10 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-50"
            >
              {saving ? 'Adding...' : 'Add advisor'}
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Name
            <input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-normal text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
            />
          </label>
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Phone
            <input
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
              inputMode="tel"
              className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-normal text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
            />
          </label>
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Email
            <input
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              type="email"
              className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-normal text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
            />
          </label>
        </div>
      </Modal>
    </div>
  )
}
