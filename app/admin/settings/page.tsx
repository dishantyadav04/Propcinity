'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Bell,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Power,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { toast } from 'sonner'
import Badge from '@/components/ui/Badge'
import Button from '@/components/ui/Button'
import PageHeader from '@/components/admin/ui/PageHeader'
import Modal from '@/components/admin/ui/Modal'
import EmptyState from '@/components/admin/ui/EmptyState'
import { useConfirm } from '@/components/admin/ui/ConfirmDialog'
import LocationLibraryManager from '@/components/admin/LocationLibraryManager'
import { adminFetch } from '@/lib/admin-fetch'
import { loadAdvisors, useAdvisors } from '@/hooks/useAdvisors'
import type { Advisor } from '@/types/admin-lead'

type TabId = 'notifications' | 'locations' | 'advisors' | 'access'

const TABS: { id: TabId; label: string; icon: typeof Bell }[] = [
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'locations', label: 'Locations', icon: MapPin },
  { id: 'advisors', label: 'Advisors', icon: UserRound },
  { id: 'access', label: 'Access', icon: ShieldCheck },
]

export default function AdminSettingsPage() {
  const [tab, setTab] = useState<TabId>('notifications')
  const [notificationEmail, setNotificationEmail] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [isLoadingSettings, setIsLoadingSettings] = useState(true)

  useEffect(() => {
    adminFetch('/api/admin/settings')
      .then((res) => res.json())
      .then((data: { settings?: { lead_notification_email?: string } }) => {
        if (data.settings?.lead_notification_email) {
          setNotificationEmail(data.settings.lead_notification_email)
        }
      })
      .catch(() => undefined)
      .finally(() => setIsLoadingSettings(false))
  }, [])

  const saveNotificationEmail = async () => {
    setIsSaving(true)
    try {
      const res = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'lead_notification_email', value: notificationEmail }),
      })
      if (!res.ok) throw new Error('Failed to save')
      toast.success('Notification email saved')
    } catch {
      toast.error('Failed to save settings')
    } finally {
      setIsSaving(false)
    }
  }

  const onTabKeyDown = (event: React.KeyboardEvent, index: number) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const direction = event.key === 'ArrowRight' ? 1 : -1
    const next = (index + direction + TABS.length) % TABS.length
    setTab(TABS[next].id)
    const element = document.getElementById(`settings-tab-${TABS[next].id}`)
    element?.focus()
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="Notifications, location libraries, advisors and access for this workspace."
      />

      <div
        role="tablist"
        aria-label="Settings sections"
        className="-mx-1 flex gap-1 overflow-x-auto rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-1"
      >
        {TABS.map((item, index) => {
          const Icon = item.icon
          const active = tab === item.id
          return (
            <button
              key={item.id}
              id={`settings-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`settings-panel-${item.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => setTab(item.id)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
              className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[var(--radius-xs)] px-3 text-sm font-bold transition-colors ${
                active
                  ? 'bg-[var(--primary)] text-white shadow-[var(--shadow-sm)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </button>
          )
        })}
      </div>

      {tab === 'notifications' && (
        <section
          id="settings-panel-notifications"
          role="tabpanel"
          aria-labelledby="settings-tab-notifications"
          className="max-w-2xl rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5"
        >
          <h2 className="text-sm font-black text-[var(--text-primary)]">Lead notifications</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Send a copy of every new lead enquiry to this address. Leave it blank to disable email alerts.
          </p>
          <label className="mt-4 block text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
            Notification email
            <input
              type="email"
              value={notificationEmail}
              onChange={(event) => setNotificationEmail(event.target.value)}
              placeholder="admin@example.com"
              disabled={isLoadingSettings}
              autoComplete="email"
              className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-none"
            />
          </label>
          <Button className="mt-4" onClick={saveNotificationEmail} loading={isSaving} disabled={isLoadingSettings}>
            Save notification email
          </Button>
        </section>
      )}

      {tab === 'locations' && (
        <section
          id="settings-panel-locations"
          role="tabpanel"
          aria-labelledby="settings-tab-locations"
          className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5"
        >
          <h2 className="text-sm font-black text-[var(--text-primary)]">Cities and localities</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            These power the location picker in the project form. Deleting a city also deletes its localities.
          </p>
          <div className="mt-4">
            <LocationLibraryManager />
          </div>
        </section>
      )}

      {tab === 'advisors' && (
        <section
          id="settings-panel-advisors"
          role="tabpanel"
          aria-labelledby="settings-tab-advisors"
          className="space-y-3"
        >
          <AdvisorManager />
        </section>
      )}

      {tab === 'access' && (
        <section
          id="settings-panel-access"
          role="tabpanel"
          aria-labelledby="settings-tab-access"
          className="grid gap-4 lg:grid-cols-2"
        >
          <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-black text-[var(--text-primary)]">Admin access</h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              The admin panel uses one shared password plus a TOTP authenticator code. Advisor profiles are labels for
              attribution, not separate logins.
            </p>
            <Link
              href="/admin/users"
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-[var(--radius)] border border-[var(--border-strong)] px-3 text-sm font-bold text-[var(--text-primary)] hover:border-[var(--primary)]"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              View admin users
            </Link>
          </div>

          <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
            <h2 className="text-sm font-black text-[var(--text-primary)]">System status</h2>
            <div className="mt-4 flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--success)]" aria-hidden="true" />
              <span className="text-sm font-bold text-[var(--text-primary)]">All services operational</span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Admin API, lead workspace and location libraries are connected.
            </p>
            <Link
              href="/admin/activity"
              className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[var(--primary)] hover:underline"
            >
              View activity log
            </Link>
          </div>
        </section>
      )}
    </div>
  )
}

function AdvisorManager() {
  const advisors = useAdvisors()
  const confirm = useConfirm()
  const nameRef = useRef<HTMLInputElement>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Advisor | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const openNew = () => {
    setEditing(null)
    setName('')
    setPhone('')
    setEmail('')
    setError('')
    setFormOpen(true)
  }

  const openEdit = (advisor: Advisor) => {
    setEditing(advisor)
    setName(advisor.name)
    setPhone(advisor.phone ?? '')
    setEmail(advisor.email ?? '')
    setError('')
    setFormOpen(true)
  }

  const submit = async () => {
    if (name.trim().length < 2) {
      setError('Enter the advisor name')
      return
    }
    setSaving(true)
    setError('')
    try {
      const res = await adminFetch('/api/admin/advisors', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editing
          ? { id: editing.id, name: name.trim(), phone: phone.trim() || null, email: email.trim() || null }
          : { name: name.trim(), phone: phone.trim() || null, email: email.trim() || null }),
      })
      const data = await res.json().catch(() => null) as { error?: string } | null
      if (!res.ok) {
        setError(data?.error ?? 'Could not save this advisor')
        return
      }
      toast.success(editing ? 'Advisor updated' : 'Advisor added')
      setFormOpen(false)
      await loadAdvisors(true)
    } catch {
      setError('Could not save this advisor')
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (advisor: Advisor) => {
    const next = !advisor.is_active
    const ok = await confirm({
      title: next ? `Reactivate ${advisor.name}?` : `Deactivate ${advisor.name}?`,
      description: next
        ? 'They will appear in assignment dropdowns again.'
        : 'Existing leads keep their assignment, but they cannot be picked for new assignments.',
      confirmLabel: next ? 'Reactivate' : 'Deactivate',
      tone: next ? 'default' : 'danger',
    })
    if (!ok) return

    setTogglingId(advisor.id)
    try {
      const res = await adminFetch('/api/admin/advisors', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: advisor.id, is_active: next }),
      })
      if (!res.ok) {
        toast.error('Could not update this advisor')
        return
      }
      toast.success(next ? 'Advisor reactivated' : 'Advisor deactivated')
      await loadAdvisors(true)
    } catch {
      toast.error('Could not update this advisor')
    } finally {
      setTogglingId(null)
    }
  }

  const activeCount = advisors.filter((advisor) => advisor.is_active).length

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-black text-[var(--text-primary)]">Advisors</h2>
          <p className="mt-0.5 text-sm text-[var(--text-muted)]">
            {activeCount} active {activeCount === 1 ? 'advisor' : 'advisors'}. Choose who you are in the header before
            logging activity.
          </p>
        </div>
        <Button size="sm" onClick={openNew}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add advisor
        </Button>
      </div>

      {advisors.length === 0 ? (
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
          <EmptyState
            icon={UserRound}
            title="No advisors yet"
            hint="Add the people who handle leads. If this stays empty, apply the lead CRM migration so the advisors table exists."
            action={<Button size="sm" onClick={openNew}>Add the first advisor</Button>}
          />
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
          {advisors.map((advisor) => (
            <li key={advisor.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--primary-light)] text-sm font-black text-[var(--primary-strong)]" aria-hidden="true">
                  {advisor.name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'A'}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-[var(--text-primary)]">{advisor.name}</p>
                    <Badge tone={advisor.is_active ? 'success' : 'neutral'}>
                      {advisor.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--text-muted)]">
                    {advisor.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3" aria-hidden="true" />
                        {advisor.phone}
                      </span>
                    )}
                    {advisor.email && (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3 w-3" aria-hidden="true" />
                        {advisor.email}
                      </span>
                    )}
                    {!advisor.phone && !advisor.email && <span>No contact details</span>}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 sm:shrink-0">
                <Button variant="secondary" size="sm" onClick={() => openEdit(advisor)}>
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  loading={togglingId === advisor.id}
                  onClick={() => void toggleActive(advisor)}
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  {advisor.is_active ? 'Deactivate' : 'Reactivate'}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        initialFocusRef={nameRef}
        title={editing ? 'Edit advisor' : 'Add advisor'}
        description="Advisors are names for assignment and attribution, not separate logins."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</Button>
            <Button size="sm" onClick={submit} loading={saving}>
              {editing ? 'Save changes' : 'Add advisor'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <label className="block text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
            Name
            <input
              ref={nameRef}
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="off"
              className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--primary)] focus:outline-none"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
              Phone
              <input
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                inputMode="tel"
                autoComplete="off"
                className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--primary)] focus:outline-none"
              />
            </label>
            <label className="block text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
              Email
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="off"
                className="mt-1.5 min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--primary)] focus:outline-none"
              />
            </label>
          </div>
          {error && <p role="alert" className="text-sm font-semibold text-[var(--danger)]">{error}</p>}
        </div>
      </Modal>
    </>
  )
}
