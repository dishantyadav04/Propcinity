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
          Upload weekly MahaRERA capture JSON files (or push from the capture CLI) to populate each project&apos;s RERA Dossier section and track weekly compliance diffs.
        </p>
      </div>
      <ReraDossierManager />
    </div>
  )
}
