'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { storage, STORAGE_KEYS } from '@/lib/storage'
import { createClient } from '@/lib/supabase'

type StoredFlag = 'done' | 'pending' | 'none'

// Result of the last Supabase check, kept in memory across page navigations.
// Without it EVERY page mount did auth.getUser() + a user_profiles query.
// Only a REGISTERED result is cached: a "guest" result can turn into "registered" at any moment
// (login / finishing onboarding), so guests are always re-checked.
const VERIFY_TTL_MS = 5 * 60 * 1000
let lastVerified: { guest: boolean; at: number } | null = null
const freshVerified = () =>
  lastVerified && Date.now() - lastVerified.at < VERIFY_TTL_MS ? lastVerified.guest : null

/** Call on sign-out / sign-in so the next page re-checks the session. */
export function resetGuestModeCache() {
  lastVerified = null
}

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
  const [verified, setVerified] = useState<boolean | null>(() => freshVerified()) // result of Supabase check

  const fromStorage: boolean | null =
    flag === 'done' ? false : flag === 'pending' ? true : null
  const isGuest = verified ?? fromStorage

  useEffect(() => {
    let cancelled = false
    if (freshVerified() !== null) return // checked a moment ago — no network call

    const check = async () => {
      const local = storage.get<boolean | null>(STORAGE_KEYS.ONBOARDING_DONE, null)
      // On a network/DB error, trust the last known local answer instead of flipping state.
      const fallbackToLocal = () => {
        if (!cancelled) setVerified(local === true ? false : true)
      }
      try {
        const supabase = createClient()
        const { data: { user }, error: userError } = await supabase.auth.getUser()

        if (!user) {
          if (userError && userError.name !== 'AuthSessionMissingError') {
            fallbackToLocal() // transient (offline, 5xx): keep the stored flag
            return
          }
          storage.remove(STORAGE_KEYS.ONBOARDING_DONE) // genuinely signed out
          if (!cancelled) setVerified(true)
          return
        }

        const { data: profile, error: profileError } = await supabase
          .from('user_profiles')
          .select('onboarding_complete')
          .eq('id', user.id)
          .maybeSingle()

        if (profileError) {
          fallbackToLocal() // do not overwrite a completed user's flag because a query failed
          return
        }

        if (profile?.onboarding_complete) {
          storage.set(STORAGE_KEYS.ONBOARDING_DONE, true)
          lastVerified = { guest: false, at: Date.now() }
          if (!cancelled) setVerified(false)
        } else {
          storage.set(STORAGE_KEYS.ONBOARDING_DONE, false)
          if (!cancelled) setVerified(true)
        }
      } catch {
        fallbackToLocal()
      }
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
