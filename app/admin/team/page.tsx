'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Check,
  Copy,
  Mail,
  Plus,
  RotateCcw,
  Settings2,
  ShieldCheck,
  ShieldOff,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import Modal from '@/components/admin/ui/Modal'
import PageLoader from '@/components/ui/PageLoader'
import { adminFetch } from '@/lib/admin-fetch'
import { formatPhone } from '@/lib/lead-format'
import type { Advisor } from '@/types/admin-lead'

type TeamMember = Advisor & {
  stats: {
    active: number
    overdue: number
    won: number
    total: number
    loanActive?: number
    loanDisbursed?: number
  }
}

type AdvisorFormState = {
  id: string | null
  name: string
  phone: string
  email: string
  can_access_property: boolean
  can_access_loan: boolean
  visibility_scope: 'assigned_only' | 'team_pool'
}

const EMPTY_FORM: AdvisorFormState = {
  id: null,
  name: '',
  phone: '',
  email: '',
  can_access_property: true,
  can_access_loan: false,
  visibility_scope: 'assigned_only',
}

async function fetchTeam(): Promise<TeamMember[]> {
  const res = await adminFetch('/api/admin/team')
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Could not load the team')
  return data.team ?? []
}

export default function AdminTeamPage() {
  const [team, setTeam] = useState<TeamMember[] | null>(null)
  const [error, setError] = useState('')
  const [editorOpen, setEditorOpen] = useState(false)
  const [form, setForm] = useState<AdvisorFormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const [inviteModal, setInviteModal] = useState<{
    name: string
    email: string
    setupUrl: string
    emailSent: boolean
    isReset: boolean
  } | null>(null)
  const [copiedUrl, setCopiedUrl] = useState(false)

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

  const openAddModal = () => {
    setForm(EMPTY_FORM)
    setEditorOpen(true)
  }

  const openEditModal = (advisor: TeamMember) => {
    setForm({
      id: advisor.id,
      name: advisor.name,
      phone: advisor.phone ?? '',
      email: advisor.email ?? '',
      can_access_property: advisor.can_access_property ?? true,
      can_access_loan: advisor.can_access_loan ?? false,
      visibility_scope: advisor.visibility_scope ?? 'assigned_only',
    })
    setEditorOpen(true)
  }

  const saveAdvisor = async () => {
    if (form.name.trim().length < 2) {
      toast.error('Enter the agent name')
      return
    }
    if (!form.can_access_loan && !form.can_access_property) {
      toast.error('Select at least one workspace role (Loan or Property)')
      return
    }
    setSaving(true)
    try {
      const payload = {
        ...(form.id ? { id: form.id } : {}),
        name: form.name.trim(),
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        can_access_loan: form.can_access_loan,
        can_access_property: form.can_access_property,
        visibility_scope: form.visibility_scope,
      }
      const res = await adminFetch('/api/admin/advisors', {
        method: form.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not save advisor')
      toast.success(form.id ? 'Agent updated' : 'Agent added')
      setEditorOpen(false)
      setForm(EMPTY_FORM)
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save advisor')
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (advisor: TeamMember) => {
    setBusyId(advisor.id)
    try {
      const res = await adminFetch('/api/admin/advisors', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: advisor.id, is_active: !advisor.is_active }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not update advisor')
      toast.success(
        advisor.is_active
          ? `${advisor.name} deactivated & sessions revoked`
          : `${advisor.name} reactivated`,
      )
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update advisor')
    } finally {
      setBusyId(null)
    }
  }

  const sendInvite = async (advisor: TeamMember) => {
    if (!advisor.email) {
      toast.error('Add an email address to this agent first (click Edit).')
      return
    }
    setBusyId(advisor.id)
    try {
      const res = await adminFetch(`/api/admin/advisors/${advisor.id}/invite`, {
        method: 'POST',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not create invite')
      setInviteModal({
        name: advisor.name,
        email: advisor.email,
        setupUrl: data.setupUrl,
        emailSent: Boolean(data.emailSent),
        isReset: false,
      })
      setCopiedUrl(false)
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create invite')
    } finally {
      setBusyId(null)
    }
  }

  const reset2fa = async (advisor: TeamMember) => {
    if (
      !window.confirm(
        `Reset 2FA for ${advisor.name}? This immediately logs them out everywhere and requires scanning a new authenticator QR code.`,
      )
    ) {
      return
    }
    setBusyId(advisor.id)
    try {
      const res = await adminFetch(`/api/admin/advisors/${advisor.id}/reset-2fa`, {
        method: 'POST',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not reset 2FA')
      setInviteModal({
        name: advisor.name,
        email: advisor.email ?? '',
        setupUrl: data.setupUrl,
        emailSent: Boolean(data.emailSent),
        isReset: true,
      })
      setCopiedUrl(false)
      await refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not reset 2FA')
    } finally {
      setBusyId(null)
    }
  }

  const copySetupUrl = async () => {
    if (!inviteModal) return
    try {
      await navigator.clipboard.writeText(inviteModal.setupUrl)
      setCopiedUrl(true)
      toast.success('One-time setup link copied')
      setTimeout(() => setCopiedUrl(false), 2000)
    } catch {
      toast.error('Could not copy link')
    }
  }

  if (error) return <p className="text-sm font-semibold text-[var(--danger)]">{error}</p>
  if (!team) return <PageLoader />

  const activeCount = team.filter((member) => member.is_active).length
  const totalActiveLeads = team.reduce((sum, member) => sum + member.stats.active, 0)
  const totalOverdue = team.reduce((sum, member) => sum + member.stats.overdue, 0)
  const totalOpenLoans = team.reduce((sum, member) => sum + (member.stats.loanActive ?? 0), 0)

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1
            className="text-2xl font-bold text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Team &amp; Agent Portal
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            <span className="font-mono font-semibold text-[var(--text-primary)]">{activeCount}</span>{' '}
            active agent{activeCount === 1 ? '' : 's'} ·{' '}
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              {totalActiveLeads}
            </span>{' '}
            property leads ·{' '}
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              {totalOpenLoans}
            </span>{' '}
            open loans ·{' '}
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              {totalOverdue}
            </span>{' '}
            overdue follow-up{totalOverdue === 1 ? '' : 's'}
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add agent
        </button>
      </div>

      {team.length === 0 ? (
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] py-16 text-center">
          <Users className="mx-auto h-10 w-10 text-[var(--text-muted)]" aria-hidden="true" />
          <p className="mt-3 font-bold text-[var(--text-primary)]">No agents yet</p>
          <p className="text-sm text-[var(--text-muted)]">
            Add your first Loan or Property agent and send them a 2FA portal invite.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full min-w-[56rem] text-left text-sm">
            <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)]">
              <tr>
                {[
                  'Agent',
                  'Workspaces & Scope',
                  'Portal & 2FA',
                  'Property',
                  'Loans',
                  'Actions',
                ].map((heading) => (
                  <th
                    key={heading}
                    className="px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {team.map((advisor) => {
                const isBusy = busyId === advisor.id
                return (
                  <tr
                    key={advisor.id}
                    className={advisor.is_active ? '' : 'bg-[var(--surface-raised)]/40 opacity-75'}
                  >
                    <td className="px-4 py-3">
                      <p className="font-bold text-[var(--text-primary)]">{advisor.name}</p>
                      <p className="font-mono text-xs text-[var(--text-secondary)]">
                        {formatPhone(advisor.phone)}
                      </p>
                      {advisor.email && (
                        <p className="text-xs text-[var(--text-muted)]">{advisor.email}</p>
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {advisor.can_access_property && (
                          <span className="rounded-[var(--radius-xs)] bg-[var(--surface-raised)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]">
                            /property
                          </span>
                        )}
                        {advisor.can_access_loan && (
                          <span className="rounded-[var(--radius-xs)] bg-[var(--primary-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary-strong)]">
                            /loan
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                        {advisor.visibility_scope === 'team_pool'
                          ? 'Assigned + Pool claim'
                          : 'Assigned only'}
                      </p>
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-[var(--radius-xs)] px-2 py-0.5 text-[11px] font-semibold ${
                            !advisor.is_active
                              ? 'bg-[var(--surface-raised)] text-[var(--text-secondary)]'
                              : advisor.portal_status === 'active'
                                ? 'bg-[var(--success-light)] text-[var(--success)]'
                                : advisor.portal_status === 'invited'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                                  : 'bg-[var(--surface-raised)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {!advisor.is_active
                            ? 'Inactive'
                            : advisor.portal_status === 'active'
                              ? 'Active'
                              : advisor.portal_status === 'invited'
                                ? 'Invited'
                                : 'Uninvited'}
                        </span>
                        {advisor.totp_enabled ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--success)]">
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            2FA
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                            <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                            No 2FA
                          </span>
                        )}
                      </div>
                      {advisor.last_login_at && (
                        <p className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">
                          Last login{' '}
                          {new Date(advisor.last_login_at).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                          })}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      <p className="font-semibold text-[var(--text-primary)]">
                        {advisor.stats.active} active
                      </p>
                      <p
                        className={
                          advisor.stats.overdue > 0
                            ? 'font-semibold text-[var(--danger)]'
                            : 'text-[var(--text-muted)]'
                        }
                      >
                        {advisor.stats.overdue} overdue · {advisor.stats.won} won
                      </p>
                    </td>

                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      <p className="font-semibold text-[var(--text-primary)]">
                        {advisor.stats.loanActive ?? 0} open
                      </p>
                      <p className="text-[var(--text-muted)]">
                        {advisor.stats.loanDisbursed ?? 0} disbursed
                      </p>
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(advisor)}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)] disabled:opacity-50"
                        >
                          <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </button>

                        {advisor.is_active && advisor.portal_status !== 'active' && (
                          <button
                            type="button"
                            onClick={() => void sendInvite(advisor)}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#AD2E00] disabled:opacity-50"
                          >
                            <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                            {advisor.portal_status === 'invited' ? 'Resend' : 'Invite'}
                          </button>
                        )}

                        {advisor.is_active && advisor.totp_enabled && (
                          <button
                            type="button"
                            onClick={() => void reset2fa(advisor)}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)] disabled:opacity-50"
                          >
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            Reset 2FA
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => void toggleActive(advisor)}
                          disabled={isBusy}
                          className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] disabled:opacity-50"
                        >
                          {isBusy ? 'Saving...' : advisor.is_active ? 'Deactivate' : 'Reactivate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Agent Modal */}
      <Modal
        open={editorOpen}
        onClose={() => !saving && setEditorOpen(false)}
        title={form.id ? 'Edit agent & roles' : 'Add agent'}
        description="Assign workspace roles (/loan and/or /property) and lead visibility scope. Changing roles revokes active agent sessions."
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              disabled={saving}
              className="h-10 rounded-[var(--radius-sm)] border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void saveAdvisor()}
              disabled={saving}
              className="h-10 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-4 text-sm font-semibold text-white hover:bg-[#AD2E00] disabled:opacity-50"
            >
              {saving ? 'Saving...' : form.id ? 'Save changes' : 'Add agent'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Full name
            <input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-normal text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Work email (required for portal invite)
              <input
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
                type="email"
                placeholder="agent@propcinity.in"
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
          </div>

          <fieldset className="space-y-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/40 p-3">
            <legend className="px-1 text-xs font-semibold text-[var(--text-secondary)]">
              Workspace access on agent.propcinity.in
            </legend>
            <label className="flex items-center gap-2.5 text-sm text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={form.can_access_property}
                onChange={(e) => setForm({ ...form, can_access_property: e.target.checked })}
                className="h-4 w-4 accent-[var(--primary-strong)]"
              />
              <span>
                <strong>Property Desk</strong> (<code>/property</code>) — property leads, site visits, share kit
              </span>
            </label>
            <label className="flex items-center gap-2.5 text-sm text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={form.can_access_loan}
                onChange={(e) => setForm({ ...form, can_access_loan: e.target.checked })}
                className="h-4 w-4 accent-[var(--primary-strong)]"
              />
              <span>
                <strong>Loan Desk</strong> (<code>/loan</code>) — loan applications, callbacks, bank rate sheet
              </span>
            </label>
          </fieldset>

          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Lead &amp; application visibility
            <select
              value={form.visibility_scope}
              onChange={(e) =>
                setForm({
                  ...form,
                  visibility_scope: e.target.value as 'assigned_only' | 'team_pool',
                })
              }
              className="mt-1 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              <option value="assigned_only">Assigned only (strictest isolation)</option>
              <option value="team_pool">Assigned + Can claim from unassigned pool</option>
            </select>
          </label>
        </div>
      </Modal>

      {/* One-time Invite / 2FA Reset Link Modal */}
      <Modal
        open={Boolean(inviteModal)}
        onClose={() => setInviteModal(null)}
        title={inviteModal?.isReset ? '2FA Reset & Re-enrollment Link' : 'Agent Portal Invite Ready'}
        description={
          inviteModal
            ? inviteModal.emailSent
              ? `An email was sent to ${inviteModal.email}. You can also copy this single-use 48-hour setup link below.`
              : `Email delivery is not configured locally. Copy and share this single-use 48-hour setup link securely with ${inviteModal.name}.`
            : undefined
        }
        footer={
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setInviteModal(null)}
              className="h-10 rounded-[var(--radius-sm)] bg-[var(--primary-strong)] px-4 text-sm font-semibold text-white hover:bg-[#AD2E00]"
            >
              Done
            </button>
          </div>
        }
      >
        {inviteModal && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={inviteModal.setupUrl}
                className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={() => void copySetupUrl()}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
              >
                {copiedUrl ? (
                  <Check className="h-3.5 w-3.5 text-[var(--success)]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedUrl ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              The agent will create a 12+ character password and scan a TOTP QR code (Google Authenticator / Authy / 1Password) before gaining access.
            </p>
          </div>
        )}
      </Modal>
    </div>
  )
}
