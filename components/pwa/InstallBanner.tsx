'use client'

import { X, Download } from 'lucide-react'

interface InstallBannerProps {
  onInstall: () => void
  onDismiss: () => void
}

export default function InstallBanner({ onInstall, onDismiss }: InstallBannerProps) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-4 sm:pb-6">
      <div className="flex w-full max-w-md items-center gap-3.5 rounded-[var(--radius)] border border-[var(--border-strong)] border-l-[3px] border-l-[var(--primary)] bg-[var(--surface)] p-4 shadow-[var(--shadow-lg)]">
        <Download className="h-5 w-5 shrink-0 text-[var(--primary-strong)]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p
            className="text-sm font-bold text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Install Propcinity
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            Faster access, works offline too.
          </p>
        </div>
        <button
          type="button"
          onClick={onInstall}
          className="shrink-0 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#AE2E00]"
        >
          Install
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="shrink-0 rounded-[var(--radius-xs)] p-1 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
