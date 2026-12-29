import Link from 'next/link'

export default function ProjectNotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-6 text-center">
      <p className="font-mono text-xs uppercase tracking-wider text-brand-strong">
        404 — Not Found
      </p>
      <h1 className="mt-2 font-display text-2xl font-bold text-ink">Project Record Not Found</h1>
      <p className="mt-2 text-sm text-ink-secondary">
        This MahaRERA registration number is not loaded in the current Propcinity RERA dataset.
      </p>
      <Link
        href="/"
        className="mt-5 rounded-xs bg-brand-strong px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-hover"
      >
        Open Default Project Dossier
      </Link>
    </main>
  )
}
