'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, ExternalLink, Globe, X } from 'lucide-react'
import { toast } from 'sonner'

interface HousieyImportedPayload {
  id?: string
  name?: string
  editUrl?: string
  summary?: {
    unitConfigsCount?: number
    mirroredImagesCount?: number
  }
}

export default function HousieyExtensionImport({ onImported }: { onImported: () => void }) {
  const router = useRouter()
  const [extVersion, setExtVersion] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [urlInput, setUrlInput] = useState('')

  useEffect(() => {
    if (typeof window === 'undefined') return
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return
      const msg = event.data as
        | { type?: string; version?: string; data?: HousieyImportedPayload }
        | null
      if (!msg || typeof msg !== 'object') return

      if (msg.type === 'PROPCINITY_RERA_EXT_READY') {
        setExtVersion(msg.version ?? '1.1.0')
      } else if (msg.type === 'PROPCINITY_HOUSIEY_IMPORTED' && msg.data) {
        const d = msg.data
        toast.success(
          `Imported "${d.name ?? 'Project'}" as a draft (${d.summary?.unitConfigsCount ?? 0} unit configs, ${d.summary?.mirroredImagesCount ?? 0} images)`,
          d.editUrl
            ? {
                action: {
                  label: 'Edit draft',
                  onClick: () => router.push(d.editUrl!),
                },
                duration: 8000,
              }
            : undefined,
        )
        onImported()
      }
    }

    window.addEventListener('message', onMessage)
    window.postMessage({ type: 'PROPCINITY_RERA_EXT_PING' }, window.location.origin)
    return () => window.removeEventListener('message', onMessage)
  }, [onImported, router])

  const openHousiey = () => {
    const trimmed = urlInput.trim()
    if (extVersion) {
      window.postMessage(
        {
          type: 'PROPCINITY_HOUSIEY_OPEN',
          url: trimmed || 'https://housiey.com/projects',
        },
        window.location.origin,
      )
      toast.info(
        'Opened Housiey in a new tab. Open any project page and click "Walk Plans & Import Draft to Propcinity".',
        { duration: 6000 },
      )
      setOpen(false)
      setUrlInput('')
      return
    }

    const fallback = trimmed && /^https?:\/\/[^/]*housiey\.com\//i.test(trimmed)
      ? trimmed
      : 'https://housiey.com/projects'
    window.open(fallback, '_blank', 'noopener,noreferrer')
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold leading-none text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)] sm:w-auto"
      >
        <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Import from Housiey</span>
        {extVersion && (
          <CheckCircle2
            className="h-3.5 w-3.5 shrink-0 text-[var(--success)]"
            aria-label={`Chrome extension v${extVersion} connected`}
          />
        )}
      </button>

      {open && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close modal"
            onClick={() => setOpen(false)}
            className="fixed inset-0 bg-black/45"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="housiey-import-title"
            className="relative z-10 w-full max-w-lg rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-[var(--shadow-lg)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="housiey-import-title" className="text-base font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
                  Import property &amp; unit plans from Housiey
                </h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Captures project details, RERA IDs, unit configurations, floor plans, master plans, and gallery images (mirrored to Cloudflare R2) directly into a new draft project.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close modal"
                className="rounded-[var(--radius-xs)] p-1 text-[var(--text-muted)] transition-colors duration-150 hover:bg-[var(--surface-raised)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4">
              {extVersion ? (
                <div className="flex items-center gap-2 rounded-[var(--radius-xs)] bg-[var(--success-light)] px-3 py-2 text-xs font-semibold text-[var(--success)]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Chrome Extension Connected (v{extVersion})
                </div>
              ) : (
                <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] p-3 text-xs text-[var(--text-primary)]">
                  <p className="font-bold">Load or Reload the Chrome Extension first:</p>
                  <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[var(--text-secondary)]">
                    <li>
                      Open <code className="rounded bg-[var(--surface)] px-1 py-0.5 font-mono">chrome://extensions</code> with <strong>Developer mode</strong> ON.
                    </li>
                    <li>
                      Click <strong>Load unpacked</strong> (or <strong>Reload</strong> if already loaded) on{' '}
                      <code className="rounded bg-[var(--surface)] px-1 py-0.5 font-mono">extensions/propcinity-rera-capture</code>.
                    </li>
                    <li>Refresh this page to see the green connected status.</li>
                  </ol>
                </div>
              )}
            </div>

            <div className="mt-4 space-y-2">
              <label htmlFor="housiey-url" className="block text-xs font-semibold text-[var(--text-secondary)]">
                Housiey project URL (optional)
              </label>
              <input
                id="housiey-url"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://housiey.com/projects/..."
                className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
              />
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-[var(--radius-xs)] border border-[var(--border)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--surface-raised)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={openHousiey}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00]"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                {urlInput.trim() ? 'Open project on Housiey' : 'Browse Housiey projects'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
