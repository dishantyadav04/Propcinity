'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { storage, STORAGE_KEYS } from '@/lib/storage'
import { createClient } from '@/lib/supabase'

type StoredFlag = 'done' | 'pending' | 'none'

function subscribe(cb: () => void) {
  window.addEventListener('storage', cb)
  return () => window.removeEventListener('storage', cb)
}

// Client snapshot: reads localStorage. Only used AFTER hydration.
function getSnapshot(): StoredFlag {
  const v = storage.get<boolean | null>(STORAGE_KEYS.ONBOARDING_DONE, null)
  return v === true ? 'done' : v === false ? 'pending' : 'none'
}

// Server + hydration snapshot: must match what the server rendered.
function getServerSnapshot(): StoredFlag {
  return 'none'
}

export function useGuestMode() {
  const flag = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const [verified, setVerified] = useState<boolean | null>(null) // result of Supabase check

  const fromStorage: boolean | null =
    flag === 'done' ? false : flag === 'pending' ? true : null
  const isGuest = verified ?? fromStorage

  useEffect(() => {
    let cancelled = false

    const check = async () => {
      try {
        const supabase = createClient()
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          // Check if onboarding is actually complete in the database
          const { data: profile } = await supabase
            .from('user_profiles')
            .select('onboarding_complete')
            .eq('id', user.id)
            .maybeSingle()

          if (profile?.onboarding_complete) {
            storage.set(STORAGE_KEYS.ONBOARDING_DONE, true)
            if (!cancelled) setVerified(false)
          } else {
            storage.set(STORAGE_KEYS.ONBOARDING_DONE, false)
            if (!cancelled) setVerified(true)
          }
          return
        }
      } catch {
        // Supabase unavailable — fall through to guest mode
      }
      storage.remove(STORAGE_KEYS.ONBOARDING_DONE)
      if (!cancelled) setVerified(true)
    }
    check()
    return () => { cancelled = true }
  }, [])

  return {
    isGuest: isGuest === true,
    isRegistered: isGuest === false,
    isChecking: isGuest === null,
    isOnboardingPending: isGuest === true && flag === 'pending',
  }
}
