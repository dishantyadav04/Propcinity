'use client'

import { useSyncExternalStore } from 'react'
import { Moon, Sun } from 'lucide-react'

const THEME_STORAGE_KEY = 'propcinity_theme'

export type ThemeMode = 'light' | 'dark'

export function applyTheme(mode: ThemeMode) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (mode === 'dark') {
    root.classList.add('dark')
    root.setAttribute('data-theme', 'dark')
  } else {
    root.classList.remove('dark')
    root.setAttribute('data-theme', 'light')
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode)
    window.dispatchEvent(new CustomEvent('propcinity-theme-change', { detail: mode }))
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function readStoredTheme(): ThemeMode {
  if (typeof document === 'undefined') return 'light'
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

function subscribeTheme(onStoreChange: () => void) {
  window.addEventListener('propcinity-theme-change', onStoreChange)
  window.addEventListener('storage', onStoreChange)
  return () => {
    window.removeEventListener('propcinity-theme-change', onStoreChange)
    window.removeEventListener('storage', onStoreChange)
  }
}

export default function ThemeToggle({ compact = true }: { compact?: boolean }) {
  const theme = useSyncExternalStore(subscribeTheme, readStoredTheme, (): ThemeMode => 'light')

  const toggle = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark'
    applyTheme(next)
  }

  if (!compact) {
    return (
      <div role="radiogroup" aria-label="Color theme" className="inline-flex rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--background)] p-0.5">
        {(['light', 'dark'] as const).map((mode) => {
          const active = theme === mode
          return (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => applyTheme(mode)}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[var(--radius-xs)] px-3 text-xs font-semibold capitalize transition-colors duration-150 ${
                active
                  ? 'bg-[var(--surface-dark)] text-[var(--text-inverse)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {mode === 'dark' ? (
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{mode}</span>
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      className="flex h-10 w-10 flex-shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
    >
      {theme === 'dark' ? (
        <Sun className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  )
}
