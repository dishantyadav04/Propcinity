'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Building2,
  HardHat,
  History,
  Image as ImageIcon,
  Landmark,
  LayoutDashboard,
  Mail,
  MapPin,
  MessageSquare,
  Newspaper,
  Plus,
  QrCode,
  Search,
  Settings,
  Users,
  UsersRound,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { adminFetch } from '@/lib/admin-fetch'

type PaletteItem = {
  id: string
  label: string
  hint?: string
  href: string
  group: string
  icon: LucideIcon
}

type SearchResponse = {
  leads: { id: string; name: string; phone: string | null; booking_ref: string | null }[]
  projects: { id: string; name: string; city: string | null }[]
  builders: { id: string; name: string }[]
}

const STATIC_COMMANDS: PaletteItem[] = [
  { id: 'overview', label: 'Overview', href: '/', group: 'Go to', icon: LayoutDashboard },
  { id: 'leads', label: 'Leads', href: '/leads', group: 'Go to', icon: MessageSquare },
  { id: 'contact', label: 'Contact inbox', href: '/contact', group: 'Go to', icon: Mail },
  { id: 'projects', label: 'Projects', href: '/projects', group: 'Go to', icon: Building2 },
  { id: 'builders', label: 'Builders', href: '/builders', group: 'Go to', icon: HardHat },
  { id: 'blogs', label: 'Blogs', href: '/blogs', group: 'Go to', icon: Newspaper },
  { id: 'banks', label: 'Banks', href: '/banks', group: 'Go to', icon: Landmark },
  { id: 'landmarks', label: 'Nearby Landmarks', href: '/landmarks', group: 'Go to', icon: MapPin },
  { id: 'webp-converter', label: 'WebP Converter', href: '/webp-converter', group: 'Go to', icon: ImageIcon },
  { id: 'rera', label: 'RERA Dossiers', href: '/rera', group: 'Go to', icon: QrCode },
  { id: 'users', label: 'Users', href: '/users', group: 'Go to', icon: Users },
  { id: 'team', label: 'Team', href: '/team', group: 'Go to', icon: UsersRound },
  { id: 'activity', label: 'Activity log', href: '/activity', group: 'Go to', icon: History },
  { id: 'settings', label: 'Settings', href: '/settings', group: 'Go to', icon: Settings },
  { id: 'new-project', label: 'New project', href: '/projects/new', group: 'Create', icon: Plus },
  { id: 'new-blog', label: 'New blog post', href: '/blogs/new', group: 'Create', icon: Plus },
  { id: 'new-builder', label: 'New builder', href: '/builders/new', group: 'Create', icon: Plus },
]

export default function CommandPalette() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResponse | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const close = useCallback(() => {
    setOpen(false)
    setQuery('')
    setResults(null)
    setActiveIndex(0)
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((value) => !value)
      }
      if (event.key === 'Escape' && open) {
        event.preventDefault()
        close()
      }
    }
    const onOpenEvent = () => setOpen(true)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('admin:command', onOpenEvent)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('admin:command', onOpenEvent)
    }
  }, [open, close])

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => inputRef.current?.focus(), 0)
    return () => clearTimeout(timer)
  }, [open])

  useEffect(() => {
    const term = query.trim()
    if (term.length < 2) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      adminFetch(`/api/admin/search?q=${encodeURIComponent(term)}`, { signal: controller.signal })
        .then((res) => res.ok ? res.json() : null)
        .then((data: SearchResponse | null) => setResults(data))
        .catch(() => {})
    }, 200)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  const items = useMemo<PaletteItem[]>(() => {
    const term = query.trim().toLowerCase()
    const staticMatches = STATIC_COMMANDS.filter((item) => !term || item.label.toLowerCase().includes(term))
    if (!results || term.length < 2) return staticMatches

    return [
      ...staticMatches,
      ...results.leads.map((lead) => ({
        id: `lead-${lead.id}`,
        label: lead.name,
        hint: lead.phone ?? lead.booking_ref ?? undefined,
        href: `/leads?view=all&scope=all&lead=${lead.id}`,
        group: 'Leads',
        icon: MessageSquare,
      })),
      ...results.projects.map((project) => ({
        id: `project-${project.id}`,
        label: project.name,
        hint: project.city ?? undefined,
        href: `/projects/${project.id}/edit`,
        group: 'Projects',
        icon: Building2,
      })),
      ...results.builders.map((builder) => ({
        id: `builder-${builder.id}`,
        label: builder.name,
        href: `/builders/${builder.id}`,
        group: 'Builders',
        icon: HardHat,
      })),
    ]
  }, [query, results])

  const resetKey = `${items.length}|${query}`
  const [prevResetKey, setPrevResetKey] = useState(resetKey)
  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey)
    setActiveIndex(0)
  }

  const selectItem = (item: PaletteItem) => {
    close()
    router.push(item.href)
  }

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => Math.min(index + 1, items.length - 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => Math.max(index - 1, 0))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const item = items[activeIndex]
      if (item) selectItem(item)
    } else if (event.key === 'Tab') {
      const focusable = panelRef.current?.querySelectorAll<HTMLElement>('input, button')
      if (!focusable || focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
  }

  if (!open) return null

  const grouped = items.reduce<Record<string, PaletteItem[]>>((groups, item) => {
    ;(groups[item.group] ??= []).push(item)
    return groups
  }, {})

  let flatIndex = -1

  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh]">
      <button
        type="button"
        aria-label="Close command palette"
        onClick={close}
        className="fixed inset-0 bg-black/45"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="relative z-10 w-full max-w-xl overflow-hidden rounded-[var(--radius)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)]"
      >
        <div className="flex items-center gap-2 border-b border-[var(--border)] px-4">
          <Search className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              const next = event.target.value
              setQuery(next)
              if (next.trim().length < 2) setResults(null)
            }}
            onKeyDown={onInputKeyDown}
            placeholder="Search leads, projects, builders or jump to a page..."
            aria-label="Search commands and records"
            aria-controls="command-results"
            aria-activedescendant={items[activeIndex] ? `command-${items[activeIndex].id}` : undefined}
            className="min-h-12 flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]"
          />
          <kbd className="hidden rounded border border-[var(--border)] bg-[var(--surface-raised)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-muted)] sm:inline">
            Esc
          </kbd>
        </div>

        <div id="command-results" className="max-h-[55vh] overflow-y-auto py-2" role="listbox">
          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-[var(--text-muted)]">
              {query.trim().length >= 2 ? 'No matches found.' : 'Type at least two characters.'}
            </p>
          ) : (
            Object.entries(grouped).map(([group, groupItems]) => (
              <div key={group} className="py-1">
                <p className="px-4 py-1 text-xs font-semibold text-[var(--text-muted)]">
                  {group}
                </p>
                {groupItems.map((item) => {
                  flatIndex += 1
                  const index = flatIndex
                  const active = index === activeIndex
                  const Icon = item.icon
                  return (
                    <button
                      key={item.id}
                      type="button"
                      id={`command-${item.id}`}
                      role="option"
                      aria-selected={active}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => selectItem(item)}
                      className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors duration-150 ${
                        active ? 'bg-[var(--primary-light)] text-[var(--primary-strong)]' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate font-semibold">{item.label}</span>
                      {item.hint && <span className="truncate font-mono text-xs text-[var(--text-muted)]">{item.hint}</span>}
                    </button>
                  )
                })}
              </div>
            ))
          )}
        </div>

        <div className="flex items-center gap-3 border-t border-[var(--border)] bg-[var(--surface-raised)]/40 px-4 py-2 text-xs font-medium text-[var(--text-muted)]">
          <span>Arrow keys to move</span>
          <span>Enter to open</span>
          <span className="ml-auto font-mono">Cmd/Ctrl + K</span>
        </div>
      </div>
    </div>
  )
}
