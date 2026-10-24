'use client'

import { useState } from 'react'
import { Share2, ExternalLink, Check } from 'lucide-react'
import { toast } from 'sonner'

// Build the URL at CLICK time from the slug. Reading window.location.href during
// render returned the previous page (/blogs) after a client-side navigation,
// because Next updates the address bar after the new page renders.
function getShareUrl(slug: string): string {
  return `${window.location.origin}/blogs/${slug}`
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through to legacy copy
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

export default function ShareButtons({ title, slug }: { title: string; slug: string }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    const ok = await copyText(getShareUrl(slug))
    if (ok) {
      setCopied(true)
      toast('Link copied')
      setTimeout(() => setCopied(false), 2000)
    } else {
      toast.error('Could not copy — please copy the link from the address bar')
    }
  }

  const handleShare = async () => {
    const url = getShareUrl(slug)
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url })
      } catch (err) {
        // user closed the share sheet → do nothing
        if ((err as DOMException)?.name !== 'AbortError') await handleCopy()
      }
      return
    }
    await handleCopy() // desktop browsers without Web Share
  }

  const btn =
    'inline-flex items-center gap-1 px-3 py-1.5 border border-[var(--border)] rounded-full text-xs font-bold text-[var(--text-secondary)] hover:border-[var(--primary)] hover:text-[var(--primary)] transition-colors'

  return (
    <div className="flex gap-2">
      <button type="button" onClick={handleShare} className={btn}>
        <Share2 className="w-3.5 h-3.5" /> Share
      </button>
      <button type="button" onClick={handleCopy} className={btn}>
        {copied ? <Check className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
        {copied ? 'Copied' : 'Copy Link'}
      </button>
    </div>
  )
}
