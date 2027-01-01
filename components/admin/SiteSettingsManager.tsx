'use client'

import { useEffect, useState } from 'react'
import { Loader2, Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import dynamic from 'next/dynamic'
import { adminFetch } from '@/lib/admin-fetch'
import {
  DEFAULT_SITE_SETTINGS,
  type SiteDocChecklistItem,
  type SiteFaqItem,
  type SiteLoanDocChecklist,
  type SiteSettings,
} from '@/lib/site-settings-defaults'

const RichTextEditor = dynamic(() => import('@/components/admin/RichTextEditor'), {
  ssr: false,
  loading: () => <div className="shimmer h-56 rounded-[var(--radius-sm)] border border-[var(--border)]" />,
})

const AdminAccountsPanel = dynamic(() => import('@/components/admin/settings/AdminAccountsPanel'), {
  ssr: false,
  loading: () => <div className="shimmer h-56 rounded-[var(--radius-sm)] border border-[var(--border)]" />,
})

const BackgroundJobsPanel = dynamic(() => import('@/components/admin/settings/BackgroundJobsPanel'), {
  ssr: false,
  loading: () => <div className="shimmer h-56 rounded-[var(--radius-sm)] border border-[var(--border)]" />,
})

type SettingsTab = 'contact' | 'loan_rules' | 'faqs' | 'checklists' | 'pages' | 'admins' | 'jobs'
type LegalPageKey = 'aboutHtml' | 'termsHtml' | 'privacyHtml' | 'cookiesHtml'
type ChecklistBucketKey = keyof SiteLoanDocChecklist

const TABS: { id: SettingsTab; label: string }[] = [
  { id: 'contact', label: 'Contact & Social' },
  { id: 'loan_rules', label: 'Loan Rules' },
  { id: 'faqs', label: 'FAQs' },
  { id: 'checklists', label: 'Loan Checklists' },
  { id: 'pages', label: 'About & Legal Pages' },
  { id: 'admins', label: 'Admin Accounts' },
  { id: 'jobs', label: 'Background Jobs' },
]

const LEGAL_TABS: { key: LegalPageKey; label: string }[] = [
  { key: 'aboutHtml', label: 'About' },
  { key: 'termsHtml', label: 'Terms & Conditions' },
  { key: 'privacyHtml', label: 'Privacy Policy' },
  { key: 'cookiesHtml', label: 'Cookie Policy' },
]

const CHECKLIST_BUCKETS: { key: ChecklistBucketKey; label: string; defaultGroup: string }[] = [
  { key: 'baseKyc', label: 'Identity & KYC (All)', defaultGroup: 'Identity & KYC' },
  { key: 'salaried', label: 'Salaried', defaultGroup: 'Income & Banking' },
  { key: 'selfEmployed', label: 'Self-Employed', defaultGroup: 'Business & Income' },
  { key: 'propertyUc', label: 'Under-Construction', defaultGroup: 'Property & MahaRERA' },
  { key: 'propertyRtm', label: 'Ready-to-Move', defaultGroup: 'Property & MahaRERA' },
]

export default function SiteSettingsManager() {
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [activeTab, setActiveTab] = useState<SettingsTab>('contact')
  const [activeLegalKey, setActiveLegalKey] = useState<LegalPageKey>('aboutHtml')

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const res = await adminFetch('/api/admin/settings')
        const data = await res.json().catch(() => ({}))
        if (active && res.ok && data.settings) {
          setSettings(data.settings as SiteSettings)
        }
      } catch {
        if (active) toast.error('Failed to load settings. Showing defaults.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const saveSection = async (patch: Partial<SiteSettings>, label: string) => {
    setSaving(true)
    try {
      const res = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Failed to save')
      if (data.settings) setSettings(data.settings as SiteSettings)
      toast.success(`${label} saved`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings')
    } finally {
      setSaving(false)
    }
  }

  const updateFaqList = (
    key: 'generalFaqs' | 'loanFaqs',
    idx: number,
    patch: Partial<SiteFaqItem>,
  ) => {
    setSettings((prev) => ({
      ...prev,
      [key]: prev[key].map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }))
  }

  const updateChecklistItem = (
    bucket: ChecklistBucketKey,
    idx: number,
    patch: Partial<SiteDocChecklistItem>,
  ) => {
    setSettings((prev) => ({
      ...prev,
      loanDocChecklist: {
        ...prev.loanDocChecklist,
        [bucket]: prev.loanDocChecklist[bucket].map((item, i) =>
          i === idx ? { ...item, ...patch } : item,
        ),
      },
    }))
  }

  if (loading) {
    return (
      <div
        role="status"
        aria-label="Loading site settings"
        className="flex items-center justify-center py-14 text-[var(--text-muted)]"
      >
        <Loader2 className="h-6 w-6 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3" role="tablist">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-11 cursor-pointer rounded-[var(--radius-xs)] border px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === tab.id
                ? 'border-[var(--surface-dark)] bg-[var(--surface-dark)] text-white'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Contact & Social */}
      {activeTab === 'contact' && (
        <section className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {([
              ['generalEmail', 'General email'],
              ['contactEmail', 'Contact form email'],
              ['privacyEmail', 'Privacy email'],
              ['legalEmail', 'Legal email'],
              ['grievanceEmail', 'Grievance officer email'],
              ['phone', 'Public phone number (optional)'],
              ['address', 'Office address / city'],
            ] as const).map(([field, label]) => (
              <label key={field} className="space-y-1 text-xs">
                <span className="font-bold text-[var(--text-primary)]">{label}</span>
                <input
                  value={settings.contact[field]}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      contact: { ...prev.contact, [field]: e.target.value },
                    }))
                  }
                  className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
            ))}
          </div>

          <div className="border-t border-[var(--border)] pt-4">
            <h2 className="mb-3 text-sm font-bold text-[var(--text-primary)]">
              Social links (full https:// URLs)
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {(['instagram', 'linkedin', 'youtube', 'x'] as const).map((net) => (
                <label key={net} className="space-y-1 text-xs">
                  <span className="font-bold capitalize text-[var(--text-primary)]">{net}</span>
                  <input
                    type="url"
                    value={settings.contact.socialLinks[net]}
                    placeholder="https://..."
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        contact: {
                          ...prev.contact,
                          socialLinks: { ...prev.contact.socialLinks, [net]: e.target.value },
                        },
                      }))
                    }
                    className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveSection({ contact: settings.contact }, 'Contact & social settings')}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save contact settings
            </button>
          </div>
        </section>
      )}

      {/* Loan Rules */}
      {activeTab === 'loan_rules' && (
        <section className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Income-to-EMI (FOIR) caps by credit band</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Enter as decimal share of monthly income (e.g. 0.50 = 50%). Per-bank woman co-applicant discounts are configured per product in /banks; the fallback default below applies when not set per bank.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {(['excellent', 'good', 'fair', 'poor', 'unknown'] as const).map((band) => (
              <label key={band} className="space-y-1 text-xs">
                <span className="font-bold capitalize text-[var(--text-primary)]">{band} FOIR</span>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={0.8}
                  value={settings.loanRules.foirByBand[band]}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      loanRules: {
                        ...prev.loanRules,
                        foirByBand: {
                          ...prev.loanRules.foirByBand,
                          [band]: Number(e.target.value) || 0,
                        },
                      },
                    }))
                  }
                  className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
                />
              </label>
            ))}

            <label className="space-y-1 text-xs">
              <span className="font-bold text-[var(--text-primary)]">Fallback woman concession (%)</span>
              <input
                type="number"
                step="0.01"
                min={0}
                max={2}
                value={settings.loanRules.defaultWomanConcessionPct}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    loanRules: {
                      ...prev.loanRules,
                      defaultWomanConcessionPct: Number(e.target.value) || 0,
                    },
                  }))
                }
                className="min-h-10 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 font-mono text-sm text-[var(--text-primary)]"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveSection({ loanRules: settings.loanRules }, 'Loan rules')}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save loan rules
            </button>
          </div>
        </section>
      )}

      {/* FAQs */}
      {activeTab === 'faqs' && (
        <div className="space-y-6">
          {([
            ['generalFaqs', 'General FAQs (/faq)'],
            ['loanFaqs', 'Home Loan FAQs (/loans)'],
          ] as const).map(([key, title]) => (
            <section
              key={key}
              className="space-y-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--text-primary)]">{title}</h2>
                <button
                  type="button"
                  onClick={() =>
                    setSettings((prev) => ({
                      ...prev,
                      [key]: [...prev[key], { question: '', answer: '' }],
                    }))
                  }
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add FAQ
                </button>
              </div>

              <div className="space-y-3">
                {settings[key].map((faq, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 border-t border-[var(--border)] pt-3 first:border-t-0 first:pt-0"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        value={faq.question}
                        aria-label={`${title} question ${idx + 1}`}
                        placeholder="Question"
                        onChange={(e) => updateFaqList(key, idx, { question: e.target.value })}
                        className="min-h-11 flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm font-semibold text-[var(--text-primary)]"
                      />
                      <button
                        type="button"
                        aria-label={`Remove FAQ ${idx + 1}`}
                        onClick={() =>
                          setSettings((prev) => ({
                            ...prev,
                            [key]: prev[key].filter((_, i) => i !== idx),
                          }))
                        }
                        className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--danger)] hover:bg-[var(--danger-light)]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={faq.answer}
                      aria-label={`${title} answer ${idx + 1}`}
                      placeholder="Answer"
                      onChange={(e) => updateFaqList(key, idx, { answer: e.target.value })}
                      className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--text-secondary)]"
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void saveSection(
                      { [key]: settings[key].filter((f) => f.question.trim() && f.answer.trim()) },
                      title,
                    )
                  }
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  Save {title}
                </button>
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Loan Document Checklists */}
      {activeTab === 'checklists' && (
        <section className="space-y-5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
          {CHECKLIST_BUCKETS.map((bucket) => (
            <div key={bucket.key} className="space-y-2 border-b border-[var(--border)] pb-4 last:border-b-0">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--text-primary)]">{bucket.label}</h2>
                <button
                  type="button"
                  onClick={() =>
                    setSettings((prev) => ({
                      ...prev,
                      loanDocChecklist: {
                        ...prev.loanDocChecklist,
                        [bucket.key]: [
                          ...prev.loanDocChecklist[bucket.key],
                          {
                            id: `${bucket.key}_${Date.now()}`,
                            group: bucket.defaultGroup,
                            label: '',
                          },
                        ],
                      },
                    }))
                  }
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add item
                </button>
              </div>

              <div className="space-y-2">
                {settings.loanDocChecklist[bucket.key].map((item, idx) => (
                  <div key={item.id} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      value={item.group}
                      aria-label={`${bucket.label} group ${idx + 1}`}
                      placeholder="Group"
                      onChange={(e) => updateChecklistItem(bucket.key, idx, { group: e.target.value })}
                      className="min-h-11 w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs sm:w-44"
                    />
                    <input
                      value={item.label}
                      aria-label={`${bucket.label} document ${idx + 1}`}
                      placeholder="Document label"
                      onChange={(e) => updateChecklistItem(bucket.key, idx, { label: e.target.value })}
                      className="min-h-11 flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      aria-label={`Remove ${bucket.label} item ${idx + 1}`}
                      onClick={() =>
                        setSettings((prev) => ({
                          ...prev,
                          loanDocChecklist: {
                            ...prev.loanDocChecklist,
                            [bucket.key]: prev.loanDocChecklist[bucket.key].filter((_, i) => i !== idx),
                          },
                        }))
                      }
                      className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center self-start rounded-[var(--radius-xs)] text-[var(--danger)] hover:bg-[var(--danger-light)] sm:self-center"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void saveSection({ loanDocChecklist: settings.loanDocChecklist }, 'Loan document checklists')
              }
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save checklists
            </button>
          </div>
        </section>
      )}

      {/* Rich-text About & Legal Pages */}
      {activeTab === 'pages' && (
        <section className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex flex-wrap gap-1.5">
            {LEGAL_TABS.map((lt) => (
              <button
                key={lt.key}
                type="button"
                onClick={() => setActiveLegalKey(lt.key)}
                className={`min-h-8 cursor-pointer rounded-[var(--radius-xs)] border px-3 py-1 text-xs font-semibold ${
                  activeLegalKey === lt.key
                    ? 'border-[var(--primary-strong)] bg-[var(--primary-light)] text-[var(--primary-strong)]'
                    : 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)]'
                }`}
              >
                {lt.label}
              </button>
            ))}
          </div>

          <RichTextEditor
            key={activeLegalKey}
            content={settings.legalPages[activeLegalKey]}
            onChange={(html) =>
              setSettings((prev) => ({
                ...prev,
                legalPages: { ...prev.legalPages, [activeLegalKey]: html },
              }))
            }
            minHeight="360px"
          />

          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[var(--text-muted)]">
              HTML is sanitized on save with our shared XSS allowlist.
            </p>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveSection({ legalPages: settings.legalPages }, 'Legal & About pages')}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              Save pages
            </button>
          </div>
        </section>
      )}

      {activeTab === 'admins' && <AdminAccountsPanel />}

      {activeTab === 'jobs' && <BackgroundJobsPanel />}
    </div>
  )
}
