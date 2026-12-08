'use client'

import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'
import { createClient } from '@/lib/supabase'

export function AdvisorTopbar({ name }: { name: string }) {
  const router = useRouter()

  const signOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.replace('/advisor/login')
  }

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface)]/95 px-4 backdrop-blur-sm md:px-8">
      <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
        Advisor Workspace · Private &amp; Audited
      </p>
      <div className="flex items-center gap-3">
        <span className="hidden text-xs font-semibold text-[var(--text-secondary)] sm:inline">
          {name}
        </span>
        <button
          type="button"
          onClick={signOut}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] px-3 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </header>
  )
}

export default AdvisorTopbar
