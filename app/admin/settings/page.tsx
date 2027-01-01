import SiteSettingsManager from '@/components/admin/SiteSettingsManager'

export default function AdminSettingsPage() {
  return (
    <div className="max-w-6xl space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <h1
          className="text-2xl font-bold tracking-tight text-[var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Site Settings &amp; Editorial Content
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Manage contact details, social links, loan FOIR rules, FAQs, legal pages, admin accounts (2FA/RBAC), and background job queues.
        </p>
      </div>
      <SiteSettingsManager />
    </div>
  )
}
