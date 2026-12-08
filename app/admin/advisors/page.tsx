'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Mail, Plus, RefreshCcw, ShieldAlert, UserCheck } from 'lucide-react'
import { toast } from 'sonner'
import PageHeader from '@/components/admin/ui/PageHeader'
import Drawer from '@/components/admin/ui/Drawer'
import Button from '@/components/ui/Button'
import Badge from '@/components/ui/Badge'
import Avatar from '@/components/ui/Avatar'
import Chip from '@/components/ui/Chip'
import { adminFetch } from '@/lib/admin-fetch'
import { loadAdvisors } from '@/hooks/useAdvisors'
import {
  SPECIALISATIONS,
  STAFF_ROLES,
  type AdvisorProfile,
  type Specialisation,
  type StaffRole,
} from '@/types/advisor'

const ROLE_LABEL: Record<StaffRole, string> = {
  advisor: 'Advisor',
  senior_advisor: 'Senior Advisor',
  legal_reviewer: 'Legal Reviewer',
  finance_consultant: 'Finance Consultant',
}

const CITY_OPTIONS = ['Pune', 'PCMC', 'Hinjewadi', 'Kharadi']
const LANGUAGE_OPTIONS = ['English', 'Marathi', 'Hindi', 'Kannada', 'Gujarati']

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  staff_role: 'advisor' as StaffRole,
  cities: ['Pune'] as string[],
  languages: ['English', 'Marathi'] as string[],
  specialisations: ['flat', 'loan'] as Specialisation[],
  budget_min: '',
  budget_max: '',
  max_active_cases: 30,
  bio: '',
}

async function fetchAdvisorsList(): Promise<AdvisorProfile[]> {
  const res = await adminFetch('/api/admin/advisors')
  if (!res.ok) throw new Error('Could not load advisors')
  const json = await res.json()
  return (json.advisors ?? []) as AdvisorProfile[]
}

export default function AdminAdvisorsPage() {
  const [advisors, setAdvisors] = useState<AdvisorProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<AdvisorProfile | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [openCasesAlert, setOpenCasesAlert] = useState<{
    advisorName: string
    cases: Array<{ id: string; stage: string; city: string | null }>
  } | null>(null)

  const refresh = useCallback(async () => {
    try {
      setAdvisors(await fetchAdvisorsList())
      void loadAdvisors(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load advisors')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    fetchAdvisorsList()
      .then((list) => {
        if (!active) return
        setAdvisors(list)
        void loadAdvisors(true)
      })
      .catch((err) => {
        if (active) toast.error(err instanceof Error ? err.message : 'Failed to load advisors')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const openAddDrawer = () => {
    setEditing(null)
    setForm(EMPTY_FORM)
    setDrawerOpen(true)
  }

  const openEditDrawer = (a: AdvisorProfile) => {
    setEditing(a)
    setForm({
      name: a.name,
      email: a.email ?? '',
      phone: a.phone ?? '',
      staff_role: a.staff_role ?? 'advisor',
      cities: a.cities?.length ? a.cities : ['Pune'],
      languages: a.languages ?? [],
      specialisations: a.specialisations ?? [],
      budget_min: a.budget_min != null ? String(a.budget_min) : '',
      budget_max: a.budget_max != null ? String(a.budget_max) : '',
      max_active_cases: a.max_active_cases ?? 30,
      bio: a.bio ?? '',
    })
    setDrawerOpen(true)
  }

  const toggleItem = <T extends string>(arr: T[], value: T): T[] =>
    arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value]

  const submitForm = async () => {
    if (form.name.trim().length < 2) {
      toast.error('Enter the advisor full name')
      return
    }
    if (!editing && !form.email.includes('@')) {
      toast.error('Enter a valid work email address')
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim() || null,
        staff_role: form.staff_role,
        cities: form.cities,
        languages: form.languages,
        specialisations: form.specialisations,
        budget_min: form.budget_min ? Number(form.budget_min) : null,
        budget_max: form.budget_max ? Number(form.budget_max) : null,
        max_active_cases: Number(form.max_active_cases) || 30,
        bio: form.bio.trim() || null,
      }

      const res = editing
        ? await adminFetch(`/api/admin/advisors/${editing.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : await adminFetch('/api/admin/advisors/invite', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, email: form.email.trim().toLowerCase() }),
          })

      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Could not save advisor')

      toast.success(editing ? 'Advisor updated' : 'Invite email sent to advisor')
      setDrawerOpen(false)
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const resendInvite = async (a: AdvisorProfile) => {
    setBusyId(a.id)
    try {
      const res = await adminFetch(`/api/admin/advisors/${a.id}/resend-invite`, { method: 'POST' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Could not resend invite')
      toast.success(`Invite resent to ${a.name}`)
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Resend failed')
    } finally {
      setBusyId(null)
    }
  }

  const toggleActive = async (a: AdvisorProfile) => {
    setBusyId(a.id)
    try {
      const res = await adminFetch(`/api/admin/advisors/${a.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !a.is_active }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Could not update status')

      if (a.is_active && Array.isArray(json.openCases) && json.openCases.length > 0) {
        setOpenCasesAlert({ advisorName: a.name, cases: json.openCases })
        toast.warning(`${a.name} deactivated — ${json.openCases.length} open case(s) need reassignment`)
      } else {
        toast.success(a.is_active ? `${a.name} deactivated` : `${a.name} reactivated`)
      }
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="max-w-6xl space-y-6">
      <PageHeader
        title="Advisors & Legal Reviewers"
        description="Invite login-capable advisors and licensed advocates, monitor case capacity, and manage access. Existing team lead metrics remain available under Team."
        actions={
          <Button onClick={openAddDrawer}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add advisor
          </Button>
        }
      />

      {openCasesAlert && (
        <div className="flex flex-col justify-between gap-3 rounded-[var(--radius)] border border-[var(--warning)]/40 bg-[var(--warning-light)] p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5 text-sm text-[#92400E]">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">
                {openCasesAlert.advisorName} was deactivated with {openCasesAlert.cases.length} open case(s).
              </p>
              <p className="text-xs">
                Reassign these cases immediately from Case Oversight so no buyer is left unattended.
              </p>
            </div>
          </div>
          <Link
            href="/admin/cases"
            className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--primary)] px-4 text-xs font-bold text-white"
          >
            Reassign in Case Oversight
          </Link>
        </div>
      )}

      <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead className="bg-[var(--surface-raised)]/60">
            <tr>
              {['Advisor', 'Role', 'Cities & Languages', 'Capacity', 'Status', 'Actions'].map((h) => (
                <th key={h} className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-[var(--text-muted)]">
                  Loading advisors...
                </td>
              </tr>
            ) : advisors.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center">
                  <UserCheck className="mx-auto h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
                  <p className="mt-2 font-bold text-[var(--text-primary)]">No advisors yet</p>
                  <p className="text-xs text-[var(--text-muted)]">Invite your first Pune advisor or licensed legal reviewer.</p>
                </td>
              </tr>
            ) : (
              advisors.map((a) => {
                const max = a.max_active_cases || 30
                const open = a.open_cases ?? 0
                const pct = Math.min(100, Math.round((open / Math.max(1, max)) * 100))
                const statusLabel = !a.is_active
                  ? 'Deactivated'
                  : a.onboarded_at
                    ? 'Active'
                    : a.invited_at
                      ? 'Invited'
                      : 'Directory only'
                const statusTone = !a.is_active
                  ? 'neutral'
                  : a.onboarded_at
                    ? 'success'
                    : 'warning'

                return (
                  <tr key={a.id} className={a.is_active ? '' : 'bg-[var(--surface-raised)]/40 opacity-75'}>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <Avatar name={a.name} src={a.photo_url} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[var(--text-primary)]">{a.name}</p>
                          <p className="truncate text-xs text-[var(--text-muted)]">{a.email || 'No work email'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={a.staff_role === 'legal_reviewer' ? 'primary' : 'neutral'}>
                        {ROLE_LABEL[a.staff_role ?? 'advisor']}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[var(--text-secondary)]">
                      <p className="font-semibold text-[var(--text-primary)]">
                        {(a.cities?.length ? a.cities : ['Pune']).join(', ')}
                      </p>
                      <p className="text-[var(--text-muted)]">
                        {(a.languages?.length ? a.languages : ['English']).join(', ')}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="w-32 space-y-1">
                        <div className="flex justify-between text-xs font-bold tabular-nums">
                          <span>{open}/{max}</span>
                          <span className="text-[var(--text-muted)]">{pct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-raised)]">
                          <div
                            className={`h-full rounded-full ${pct >= 85 ? 'bg-[var(--warning)]' : 'bg-[var(--primary)]'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={statusTone}>{statusLabel}</Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {a.is_active && !a.onboarded_at && a.email && (
                          <button
                            type="button"
                            disabled={busyId === a.id}
                            onClick={() => resendInvite(a)}
                            className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--surface-raised)] disabled:opacity-50"
                          >
                            <RefreshCcw className="h-3 w-3" aria-hidden="true" />
                            Resend
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditDrawer(a)}
                          className="rounded-[var(--radius-xs)] border border-[var(--border)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busyId === a.id}
                          onClick={() => toggleActive(a)}
                          className="rounded-[var(--radius-xs)] border border-[var(--border)] px-2.5 py-1.5 text-xs font-bold text-[var(--danger)] hover:bg-[var(--danger-light)] disabled:opacity-50"
                        >
                          {a.is_active ? 'Deactivate' : 'Reactivate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      <Drawer
        open={drawerOpen}
        onClose={() => !saving && setDrawerOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add advisor'}
        description={
          editing
            ? 'Update staff role, capacity, or coverage areas.'
            : 'Sends a Supabase invite link to a dedicated work email. Advisors set their password and enrol TOTP MFA on first sign-in.'
        }
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDrawerOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={submitForm} loading={saving}>
              <Mail className="h-4 w-4" aria-hidden="true" />
              {editing ? 'Save changes' : 'Send invite email'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Full name
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] px-3 py-2 text-sm font-medium text-[var(--text-primary)]"
            />
          </label>

          {!editing && (
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Work email (must not be an existing buyer email)
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="advisor@propcinity.in"
                className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] px-3 py-2 text-sm font-medium text-[var(--text-primary)]"
              />
            </label>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Phone
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] px-3 py-2 text-sm font-medium text-[var(--text-primary)]"
              />
            </label>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Staff role
              <select
                value={form.staff_role}
                onChange={(e) => setForm({ ...form, staff_role: e.target.value as StaffRole })}
                className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm font-medium text-[var(--text-primary)]"
              >
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                ))}
              </select>
            </label>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Cities</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CITY_OPTIONS.map((city) => (
                <Chip
                  key={city}
                  selected={form.cities.includes(city)}
                  onClick={() => setForm({ ...form, cities: toggleItem(form.cities, city) })}
                >
                  {city}
                </Chip>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Languages</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {LANGUAGE_OPTIONS.map((lang) => (
                <Chip
                  key={lang}
                  selected={form.languages.includes(lang)}
                  onClick={() => setForm({ ...form, languages: toggleItem(form.languages, lang) })}
                >
                  {lang}
                </Chip>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Specialisations</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SPECIALISATIONS.map((spec) => (
                <Chip
                  key={spec}
                  selected={form.specialisations.includes(spec)}
                  onClick={() =>
                    setForm({ ...form, specialisations: toggleItem(form.specialisations, spec) })
                  }
                >
                  {spec}
                </Chip>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Min budget (INR)
              <input
                type="number"
                value={form.budget_min}
                onChange={(e) => setForm({ ...form, budget_min: e.target.value })}
                placeholder="5000000"
                className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] px-3 py-2 text-sm font-medium text-[var(--text-primary)]"
              />
            </label>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Max budget (INR)
              <input
                type="number"
                value={form.budget_max}
                onChange={(e) => setForm({ ...form, budget_max: e.target.value })}
                placeholder="30000000"
                className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] px-3 py-2 text-sm font-medium text-[var(--text-primary)]"
              />
            </label>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Max active cases
              <input
                type="number"
                min={1}
                max={100}
                value={form.max_active_cases}
                onChange={(e) => setForm({ ...form, max_active_cases: Number(e.target.value) || 30 })}
                className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] px-3 py-2 text-sm font-medium text-[var(--text-primary)]"
              />
            </label>
          </div>
        </div>
      </Drawer>
    </div>
  )
}
