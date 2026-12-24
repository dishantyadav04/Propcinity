'use client'

import { RefreshCw, WifiOff } from 'lucide-react'

export default function OfflinePage() {
  return (
    <div className="architectural-grid flex min-h-[75vh] items-center justify-center bg-[var(--background)] px-4 py-16">
      <section aria-labelledby="offline-heading" className="w-full max-w-md rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-8 text-center shadow-[var(--shadow)] sm:p-10">
        <div className="mx-auto flex items-center justify-center text-[var(--primary-strong)]">
          <WifiOff className="h-9 w-9" aria-hidden="true" />
        </div>
        <p className="mt-4 font-mono text-xs font-semibold text-[var(--text-muted)]">
          Connection unavailable
        </p>
        <h1
          id="offline-heading"
          className="mt-1.5 text-2xl font-bold text-[var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          You&apos;re offline
        </h1>
        <p className="mx-auto mt-2.5 max-w-sm text-sm leading-relaxed text-[var(--text-secondary)]">
          Looks like you&apos;ve lost your connection. Check your network and try again. Pages you&apos;ve already visited may still be available.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-6 py-2.5 text-sm font-semibold text-white shadow-[var(--shadow-primary)] transition-colors duration-150 hover:bg-[var(--primary-hover)]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Retry
        </button>
      </section>
    </div>
  )
}
