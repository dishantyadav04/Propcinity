'use client'

import { useEffect, useState } from 'react'
import { UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { getActingAs, setActingAs } from '@/lib/admin-fetch'
import { useAdvisors } from '@/hooks/useAdvisors'

export default function ActingAsSelector({ compact = false }: { compact?: boolean }) {
  const advisors = useAdvisors()
  const active = advisors.filter((advisor) => advisor.is_active)
  const [actor, setActor] = useState<string>('')

  useEffect(() => {
    const sync = () => setActor(getActingAs() ?? '')
    sync()
    window.addEventListener('admin:actor', sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('admin:actor', sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const onChange = (value: string) => {
    setActor(value)
    setActingAs(value || null)
    const name = active.find((advisor) => advisor.id === value)?.name
    toast.success(value ? `Acting as ${name ?? 'advisor'}` : 'Acting as Admin')
  }

  return (
    <label className="inline-flex min-h-9 items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 text-[var(--text-muted)] focus-within:border-[var(--primary-strong)]">
      <UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="sr-only">Acting as</span>
      <select
        value={actor}
        onChange={(event) => onChange(event.target.value)}
        aria-label="Acting as"
        className="max-w-32 cursor-pointer bg-transparent py-1.5 text-xs font-semibold text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]"
      >
        <option value="">Admin</option>
        {active.map((advisor) => (
          <option key={advisor.id} value={advisor.id}>{advisor.name}</option>
        ))}
      </select>
      {!compact && (
        <span className="hidden text-xs font-medium text-[var(--text-muted)] sm:inline">Acting as</span>
      )}
    </label>
  )
}
