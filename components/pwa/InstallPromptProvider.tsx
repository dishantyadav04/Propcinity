'use client'

import { createContext, useContext, useState, useCallback, useEffect } from 'react'
import InstallBanner from './InstallBanner'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

interface InstallPromptContextValue {
  promptInstall: () => void
  canInstall: boolean
}

const InstallPromptContext = createContext<InstallPromptContextValue | null>(null)

export function useInstallPrompt() {
  const ctx = useContext(InstallPromptContext)
  if (!ctx) throw new Error('useInstallPrompt must be used within InstallPromptProvider')
  return ctx
}

const DISMISS_KEY = 'propcinity_install_dismissed_at'
const DISMISS_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000 // 14 days

export default function InstallPromptProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [showBanner, setShowBanner] = useState(false)

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    if (isStandalone) return

    const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) ?? 0)
    const inCooldown = dismissedAt > 0 && Date.now() - dismissedAt < DISMISS_COOLDOWN_MS

    // Always capture the event (so manual install keeps working); the cooldown only hides the banner.
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
      if (!inCooldown) setShowBanner(true)
    }
    const onInstalled = () => {
      setDeferredPrompt(null)
      setShowBanner(false)
    }

    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return
    await deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    if (outcome === 'dismissed') localStorage.setItem(DISMISS_KEY, String(Date.now()))
    setDeferredPrompt(null)
    setShowBanner(false)
  }, [deferredPrompt])

  const dismiss = useCallback(() => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()))
    setShowBanner(false)
  }, [])

  return (
    <InstallPromptContext.Provider value={{ promptInstall, canInstall: !!deferredPrompt }}>
      {children}
      {showBanner && deferredPrompt && (
        <InstallBanner onInstall={promptInstall} onDismiss={dismiss} />
      )}
    </InstallPromptContext.Provider>
  )
}
