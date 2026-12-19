import ReraDossierManager from '@/components/admin/ReraDossierManager'

export default function AdminReraPage() {
  return (
    <div className="max-w-6xl space-y-6 p-6 sm:p-8">
      <div>
        <h1
          className="text-2xl font-black tracking-tight text-[var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          RERA Weekly Sync &amp; Dossiers
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Fetch MahaRERA data directly from the admin panel, launch a one-click local browser capture for full MahaCRITI tabs, or upload capture JSON files to update Supabase and each project&apos;s RERA Dossier section.
        </p>
      </div>
      <ReraDossierManager />
    </div>
  )
}
