'use client'

import { useCallback, useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react'
import { toast } from 'sonner'
import { adminFetch } from '@/lib/admin-fetch'

type AdminRole = 'super_admin' | 'editor' | 'viewer'

interface AdminAccountRow {
  id: string
  name: string
  email: string
  role: AdminRole
  is_active: boolean
  totp_enabled: boolean
  totp_enabled_at: string | null
  last_login_at: string | null
  created_at: string
}

interface ProvisionedCredentials {
  admin: AdminAccountRow
  totpUri: string
  totpSecret: string
  recoveryCodes: string[]
}

function formatDateTime(value: string | null): string {
  if (!value) return 'Never'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return 'Never'
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function AdminAccountsPanel() {
  const [admins, setAdmins] = useState<AdminAccountRow[]>([])
  const [loading, setLoading] = useState(true)
  const [forbidden, setForbidden] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  // New admin form state
  const [showCreate, setShowCreate] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<AdminRole>('editor')
  const [creating, setCreating] = useState(false)
  const [provisioned, setProvisioned] = useState<ProvisionedCredentials | null>(null)
  const [copiedKey, setCopiedKey] = useState<'secret' | 'codes' | null>(null)

  const loadAdmins = useCallback(async () => {
    setLoading(true)
    setForbidden(false)
    try {
      const res = await adminFetch('/api/admin/admins', { cache: 'no-store' })
      if (res.status === 403) {
        setForbidden(true)
        return
      }
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Failed to load admins')
      setAdmins(Array.isArray(data.admins) ? (data.admins as AdminAccountRow[]) : [])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load admin accounts')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (active) void loadAdmins()
    })
    return () => {
      active = false
    }
  }, [loadAdmins])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreating(true)
    try {
      const res = await adminFetch('/api/admin/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          role,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'Failed to create admin')
      }

      let secret = ''
      try {
        secret = new URL(String(data.totpUri)).searchParams.get('secret') ?? ''
      } catch {
        secret = ''
      }

      setProvisioned({
        admin: data.admin as AdminAccountRow,
        totpUri: String(data.totpUri),
        totpSecret: secret,
        recoveryCodes: Array.isArray(data.recoveryCodes) ? (data.recoveryCodes as string[]) : [],
      })
      setName('')
      setEmail('')
      setPassword('')
      setRole('editor')
      setShowCreate(false)
      toast.success('Admin account created — save the QR code and recovery codes now')
      await loadAdmins()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create admin')
    } finally {
      setCreating(false)
    }
  }

  const handlePatch = async (
    id: string,
    patch: { role?: AdminRole; is_active?: boolean; revoke_sessions?: boolean },
    successMsg: string,
  ) => {
    setBusyId(id)
    try {
      const res = await adminFetch('/api/admin/admins', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...patch }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Update failed')
      toast.success(successMsg)
      await loadAdmins()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update admin')
    } finally {
      setBusyId(null)
    }
  }

  const copyText = async (text: string, which: 'secret' | 'codes') => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(which)
      toast.success(which === 'secret' ? 'TOTP setup key copied' : 'Recovery codes copied')
      window.setTimeout(() => setCopiedKey(null), 2000)
    } catch {
      toast.error('Could not access clipboard')
    }
  }

  if (forbidden) {
    return (
      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--text-secondary)]">
        <p className="font-semibold text-[var(--text-primary)]">Super-admin access required</p>
        <p className="mt-1">Only accounts with the <span className="font-mono">super_admin</span> role can view or manage admin accounts.</p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
        <div>
          <h2 className="text-base font-bold text-[var(--text-primary)]">Admin Accounts &amp; 2FA</h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Each admin signs in with their own work email, scrypt password, encrypted TOTP 2FA, and RBAC role.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAdmins()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#AD2E00]"
          >
            <Plus className="h-3.5 w-3.5" />
            {showCreate ? 'Close Form' : 'Add Admin'}
          </button>
        </div>
      </div>

      {/* One-time credentials card right after provisioning */}
      {provisioned && (
        <div className="space-y-4 rounded-[var(--radius)] border-2 border-[var(--primary-strong)]/40 bg-[var(--surface)] p-6 shadow-[var(--shadow-sm)]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary-light)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--primary-strong)]">
                <KeyRound className="h-3 w-3" /> Shown Once Only
              </span>
              <h3 className="mt-2 text-base font-bold text-[var(--text-primary)]">
                2FA Enrollment for {provisioned.admin.name} ({provisioned.admin.email})
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Scan the QR code in Google Authenticator / 1Password / Authy and save the 8 backup recovery codes before dismissing.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setProvisioned(null)}
              className="rounded-[var(--radius-xs)] border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Done, I saved these
            </button>
          </div>

          <div className="grid gap-6 md:grid-cols-[200px_1fr]">
            <div className="flex flex-col items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-white p-4">
              <QRCodeSVG value={provisioned.totpUri} size={160} level="M" />
              <p className="mt-2 text-[11px] font-medium text-neutral-600">Scan with Authenticator</p>
            </div>

            <div className="space-y-4">
              {provisioned.totpSecret && (
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">Manual setup key</p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]">
                      {provisioned.totpSecret}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copyText(provisioned.totpSecret, 'secret')}
                      className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                    >
                      {copiedKey === 'secret' ? <Check className="h-3.5 w-3.5 text-[var(--success)]" /> : <Copy className="h-3.5 w-3.5" />}
                      Copy
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    Single-use recovery codes ({provisioned.recoveryCodes.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => void copyText(provisioned.recoveryCodes.join('\n'), 'codes')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary-strong)] hover:underline"
                  >
                    {copiedKey === 'codes' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy all
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {provisioned.recoveryCodes.map((code) => (
                    <code
                      key={code}
                      className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-center font-mono text-xs font-semibold text-[var(--text-primary)]"
                    >
                      {code}
                    </code>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create admin form */}
      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5"
        >
          <h3 className="text-sm font-bold text-[var(--text-primary)]">Provision new admin account</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="new-admin-name" className="text-xs font-semibold text-[var(--text-secondary)]">
                Full name
              </label>
              <input
                id="new-admin-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Aarav Kulkarni"
                className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="new-admin-email" className="text-xs font-semibold text-[var(--text-secondary)]">
                Work email
              </label>
              <input
                id="new-admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@propcinity.in"
                className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="new-admin-password" className="text-xs font-semibold text-[var(--text-secondary)]">
                Initial password (12+ chars, upper/lower/number)
              </label>
              <input
                id="new-admin-password"
                type="password"
                required
                minLength={12}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="StrongPass1234"
                className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="new-admin-role" className="text-xs font-semibold text-[var(--text-secondary)]">
                Role
              </label>
              <select
                id="new-admin-role"
                value={role}
                onChange={(e) => setRole(e.target.value as AdminRole)}
                className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
              >
                <option value="super_admin">super_admin (full access + manage admins)</option>
                <option value="editor">editor (manage projects, leads, blogs)</option>
                <option value="viewer">viewer (read-only)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-[var(--radius-xs)] border border-[var(--border)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[#AD2E00] disabled:opacity-50"
            >
              {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Create Account &amp; Generate 2FA
            </button>
          </div>
        </form>
      )}

      {/* Accounts list */}
      <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-xs text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading admin accounts...
          </div>
        ) : admins.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            No individual admin accounts found yet. Click &quot;Add Admin&quot; to create one.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--background)] text-[var(--text-muted)]">
                <th className="px-4 py-3 font-semibold">Admin</th>
                <th className="px-4 py-3 font-semibold">Role</th>
                <th className="px-4 py-3 font-semibold">Status &amp; 2FA</th>
                <th className="px-4 py-3 font-semibold">Last Login</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {admins.map((a) => {
                const isBusy = busyId === a.id
                return (
                  <tr key={a.id} className="hover:bg-[var(--surface-raised)]/40">
                    <td className="px-4 py-3">
                      <p className="font-bold text-[var(--text-primary)]">{a.name}</p>
                      <p className="font-mono text-[11px] text-[var(--text-muted)]">{a.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Role for ${a.name}`}
                        value={a.role}
                        disabled={isBusy}
                        onChange={(e) =>
                          void handlePatch(
                            a.id,
                            { role: e.target.value as AdminRole },
                            `Updated ${a.name} role & revoked active sessions`,
                          )
                        }
                        className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                      >
                        <option value="super_admin">super_admin</option>
                        <option value="editor">editor</option>
                        <option value="viewer">viewer</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            a.is_active
                              ? 'bg-[var(--success-light)] text-[var(--success)]'
                              : 'bg-[var(--danger-light)] text-[var(--danger)]'
                          }`}
                        >
                          {a.is_active ? 'Active' : 'Disabled'}
                        </span>
                        {a.totp_enabled && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--background)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                            <ShieldCheck className="h-3 w-3 text-[var(--success)]" /> 2FA
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[var(--text-secondary)]">
                      {formatDateTime(a.last_login_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handlePatch(
                              a.id,
                              { revoke_sessions: true },
                              `Revoked all active sessions for ${a.name}`,
                            )
                          }
                          title="Force sign out everywhere"
                          className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
                        >
                          <LogOut className="h-3 w-3" />
                          Kill Sessions
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handlePatch(
                              a.id,
                              { is_active: !a.is_active },
                              a.is_active
                                ? `Disabled ${a.name} and revoked sessions`
                                : `Re-enabled ${a.name}`,
                            )
                          }
                          className={`inline-flex items-center gap-1 rounded-[var(--radius-xs)] border px-2.5 py-1.5 text-[11px] font-semibold disabled:opacity-50 ${
                            a.is_active
                              ? 'border-[var(--danger)]/30 bg-[var(--danger-light)] text-[var(--danger)] hover:opacity-90'
                              : 'border-[var(--success)]/30 bg-[var(--success-light)] text-[var(--success)] hover:opacity-90'
                          }`}
                        >
                          {a.is_active ? <UserX className="h-3 w-3" /> : <UserCheck className="h-3 w-3" />}
                          {a.is_active ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
