'use client'

import { useState } from 'react'
import { Share2, MessageCircle, Link2 } from 'lucide-react'
import { toast } from 'sonner'
import { copyText } from '@/lib/share'

export default function ShareComparisonButton({ projects }: { projects: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false)
  if (projects.length < 2) return null

  // Built at click time so it always reflects the current selection
  const url = () => `${window.location.origin}/compare?ids=${projects.map((p) => p.id).join(',')}`
  const title = () => `Compare ${projects.map((p) => p.name).join(' vs ')} on Propcinity`

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: title(), url: url() })
        return
      } catch (err) {
        if ((err as Error).name === 'AbortError') return
      }
    }
    setOpen((o) => !o)
  }
  const whatsapp = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(`${title()}\n${url()}`)}`, '_blank', 'noopener,noreferrer')
    setOpen(false)
  }
  const copy = async () => {
    toast((await copyText(url())) ? 'Link copied' : 'Could not copy, please copy the address bar')
    setOpen(false)
  }

  return (
    <div className="relative">
      <button type="button" onClick={share} aria-haspopup="menu" aria-expanded={open}
        className="inline-flex items-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border)] bg-white px-3 py-2 text-sm font-semibold">
        <Share2 className="h-4 w-4" aria-hidden="true" /> Share
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-2 w-48 rounded-lg border border-[var(--border)] bg-white p-1 shadow-lg">
          <button role="menuitem" onClick={whatsapp} className="flex w-full items-center gap-2 rounded px-3 py-2 text-sm hover:bg-[var(--surface-raised)]">
            <MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp
          </button>
          <button role="menuitem" onClick={copy} className="flex w-full items-center gap-2 rounded px-3 py-2 text-sm hover:bg-[var(--surface-raised)]">
            <Link2 className="h-4 w-4" aria-hidden="true" /> Copy link
          </button>
        </div>
      )}
    </div>
  )
}
