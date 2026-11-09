'use client'

import { useState } from 'react'
import { Share2, ExternalLink, Check } from 'lucide-react'
import { toast } from 'sonner'
import { copyText } from '@/lib/share'

// Build the URL at CLICK time from the slug. Reading window.location.href during
// render returned the previous page (/blogs) after a client-side navigation,
// because Next updates the address bar after the new page renders.
function getShareUrl(slug: string): string {
  return `${window.location.origin}/blogs/${slug}`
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
