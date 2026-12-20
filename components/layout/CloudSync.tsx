'use client'

import { useEffect } from 'react'
import { createClient } from '@/lib/supabase'
import { syncAll } from '@/lib/cloud-sync'

const MIN_GAP_MS = 20 * 1000

/**
 * Invisible. Keeps preferences + Dashboard picks identical across the user's devices:
 * syncs on load, when the tab/app comes back to the foreground, when the network returns,
 * and right after sign-in.
 */
export default function CloudSync() {
  useEffect(() => {
    let last = 0
    const run = () => {
      const now = Date.now()
      if (now - last < MIN_GAP_MS) return
      last = now
      void syncAll()
    }
    const onVisible = () => { if (document.visibilityState === 'visible') run() }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      return
    }

    run()
    window.addEventListener('focus', run)
    window.addEventListener('online', run)
    document.addEventListener('visibilitychange', onVisible)

    const { data: sub } = createClient().auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') { last = 0; setTimeout(run, 0) }
    })

    return () => {
      window.removeEventListener('focus', run)
      window.removeEventListener('online', run)
      document.removeEventListener('visibilitychange', onVisible)
      sub.subscription.unsubscribe()
    }
  }, [])

  return null
}
