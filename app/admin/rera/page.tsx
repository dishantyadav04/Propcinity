import ReraDossierManager from '@/components/admin/ReraDossierManager'

export default function AdminReraPage() {
  return (
    <div className="max-w-6xl space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <h1
          className="text-2xl font-bold tracking-tight text-[var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          RERA Dossiers &amp; Sync
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Track every project&apos;s RERA registrations and sync full dossiers automatically from MahaRERA&apos;s public project API into Supabase and each project&apos;s RERA Dossier section.
        </p>
      </div>
      <ReraDossierManager />
    </div>
  )
}
