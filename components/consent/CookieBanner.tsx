'use client'

import { useState, useRef, useEffect } from 'react'
import { Lock, X } from 'lucide-react'
import { CookieConsent } from '@/lib/cookie-consent'

interface CookieBannerProps {
  onAcceptAll: () => void
  onEssentialOnly: () => void
  onUpdatePreferences: (prefs: Omit<CookieConsent, 'essential' | 'version' | 'timestamp'>) => void
  onOpenPreferences: () => void
  showModal: boolean
  onCloseModal: () => void
  hasExistingConsent: boolean
}

export default function CookieBanner({
  onAcceptAll,
  onEssentialOnly,
  onUpdatePreferences,
  onOpenPreferences,
  showModal,
  onCloseModal,
  hasExistingConsent,
}: CookieBannerProps) {
  const [prefs, setPrefs] = useState({ analytics: false, functional: false })
  const modalRef = useRef<HTMLDivElement>(null)
  const prevFocusedRef = useRef<HTMLElement | null>(null)
  const firstFocusableRef = useRef<HTMLButtonElement | null>(null)
  const lastFocusableRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (showModal) {
      prevFocusedRef.current = document.activeElement as HTMLElement
      const timer = setTimeout(() => {
        firstFocusableRef.current?.focus()
      }, 100)
      return () => clearTimeout(timer)
    } else if (prevFocusedRef.current) {
      prevFocusedRef.current.focus()
      prevFocusedRef.current = null
    }
  }, [showModal])

  useEffect(() => {
    if (!showModal) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && hasExistingConsent) {
        onCloseModal()
        return
      }
      if (e.key === 'Tab') {
        if (!firstFocusableRef.current || !lastFocusableRef.current) return
        if (e.shiftKey && document.activeElement === firstFocusableRef.current) {
          e.preventDefault()
          lastFocusableRef.current.focus()
        } else if (!e.shiftKey && document.activeElement === lastFocusableRef.current) {
          e.preventDefault()
          firstFocusableRef.current.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [showModal, hasExistingConsent, onCloseModal])

  const handleSave = () => {
    onUpdatePreferences({ analytics: prefs.analytics, functional: prefs.functional })
  }

  return (
    <>
      {/* Banner */}
      <div
        className="fixed bottom-0 left-0 right-0 z-40 motion-safe:animate-slide-up"
        role="dialog"
        aria-modal="false"
        aria-label="Cookie consent"
      >
        <div className="border-t border-white/15 bg-[var(--surface-dark)] text-[var(--text-inverse)] shadow-[var(--shadow-lg)]">
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-4 sm:flex-row sm:px-6 sm:py-5">
            <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="mt-0.5 h-6 w-6 shrink-0 text-white sm:mt-0"
              >
                <rect x="2.5" y="2.5" width="19" height="19" rx="3" stroke="currentColor" strokeWidth="2" />
                <path
                  d="M8.5 17V7H13.5C15.4 7 16.75 8.15 16.75 9.95C16.75 11.75 15.4 12.9 13.5 12.9H8.5"
                  stroke="var(--primary)"
                  strokeWidth="2.2"
                  strokeLinecap="square"
                />
                <rect x="14.5" y="14.5" width="3" height="3" fill="var(--primary)" />
              </svg>
              <div className="min-w-0">
                <p
                  className="text-sm font-bold text-white"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  We use cookies to improve your experience
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs text-[#C9C4B9]">
                  Essential cookies keep sign-in and security working. Analytics and functional cookies help us improve the product. You&apos;re in control.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onAcceptAll}
                className="rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AE2E00]"
              >
                Accept All
              </button>
              <button
                type="button"
                onClick={onEssentialOnly}
                className="rounded-[var(--radius-xs)] border border-white/20 px-4 py-2 text-sm font-semibold text-[#E8E4DC] transition-colors duration-150 hover:border-white/40 hover:text-white"
              >
                Essential Only
              </button>
              <button
                type="button"
                onClick={onOpenPreferences}
                className="px-2 py-2 text-sm font-semibold text-[#FF8552] underline underline-offset-4 transition-colors duration-150 hover:text-white"
              >
                Manage Preferences
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Preferences Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cookie preferences"
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label="Close cookie preferences"
            onClick={() => {
              if (hasExistingConsent) onCloseModal()
            }}
            className="fixed inset-0 cursor-default bg-black/65 backdrop-blur-sm"
          />

          <div
            ref={modalRef}
            className="relative z-10 w-full max-w-md rounded-[var(--radius)] border border-white/15 bg-[var(--surface-dark)] p-6 text-[var(--text-inverse)] shadow-[var(--shadow-lg)]"
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2
                className="text-lg font-bold text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Cookie Preferences
              </h2>
              {hasExistingConsent && (
                <button
                  type="button"
                  onClick={onCloseModal}
                  ref={firstFocusableRef}
                  className="rounded-[var(--radius-xs)] p-1.5 text-[#C9C4B9] transition-colors duration-150 hover:bg-white/10 hover:text-white"
                  aria-label="Close preferences"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              )}
            </div>
            <p className="mb-5 text-sm leading-relaxed text-[#C9C4B9]">
              Control how Propcinity uses cookies on your device. Your choices are saved locally.
            </p>

            {/* Essential */}
            <div className="flex items-start gap-3 border-b border-white/10 py-3.5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#FF8552]" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p
                  className="text-sm font-bold text-white"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Essential
                </p>
                <p className="mt-0.5 text-xs text-[#B8B3A8]">
                  Required for the site to work. Cannot be disabled.
                </p>
              </div>
              <span className="shrink-0 rounded-[var(--radius-xs)] border border-[#FF8552]/30 bg-[#FF4500]/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#FF9B71]">
                Always on
              </span>
            </div>

            {/* Analytics */}
            <div className="flex items-start gap-3 border-b border-white/10 py-3.5">
              <div className="min-w-0 flex-1">
                <p
                  className="text-sm font-bold text-white"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Analytics
                </p>
                <p className="mt-0.5 text-xs text-[#B8B3A8]">
                  Helps us understand how visitors use Propcinity. No personally identifiable data is shared.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Toggle analytics cookies"
                aria-checked={prefs.analytics}
                ref={!hasExistingConsent ? firstFocusableRef : undefined}
                onClick={() => setPrefs((p) => ({ ...p, analytics: !p.analytics }))}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-dark)] ${
                  prefs.analytics ? 'bg-[var(--primary)]' : 'bg-white/20'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
                    prefs.analytics ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Functional */}
            <div className="flex items-start gap-3 border-b border-white/10 py-3.5">
              <div className="min-w-0 flex-1">
                <p
                  className="text-sm font-bold text-white"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Functional
                </p>
                <p className="mt-0.5 text-xs text-[#B8B3A8]">
                  Improves your experience by remembering your preferences and enabling features like AI chat.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Toggle functional cookies"
                aria-checked={prefs.functional}
                onClick={() => setPrefs((p) => ({ ...p, functional: !p.functional }))}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-dark)] ${
                  prefs.functional ? 'bg-[var(--primary)]' : 'bg-white/20'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
                    prefs.functional ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={handleSave}
                ref={!hasExistingConsent ? lastFocusableRef : undefined}
                className="flex-1 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AE2E00]"
              >
                Save Preferences
              </button>
              <button
                type="button"
                ref={hasExistingConsent ? lastFocusableRef : undefined}
                onClick={() => {
                  if (hasExistingConsent) onCloseModal()
                }}
                className="flex-1 rounded-[var(--radius-xs)] border border-white/20 py-2.5 text-sm font-semibold text-[#E8E4DC] transition-colors duration-150 hover:border-white/40 hover:text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
