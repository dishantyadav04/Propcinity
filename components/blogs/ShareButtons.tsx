'use client'

import { useState } from 'react'
import { Share2, Link2, Check } from 'lucide-react'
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
      toast.error('Could not copy the link. Please copy it from the address bar.')
    }
  }

  const handleShare = async () => {
    const url = getShareUrl(slug)
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url })
      } catch (err) {
        // user closed the share sheet -> do nothing
        if ((err as DOMException)?.name !== 'AbortError') await handleCopy()
      }
      return
    }
    await handleCopy() // desktop browsers without Web Share
  }

  const btn =
    'inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--primary-strong)] hover:text-[var(--primary-strong)]'

  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={handleShare} className={btn}>
        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
        Share
      </button>
      <button type="button" onClick={handleCopy} className={btn}>
        {copied ? (
          <Check className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden="true" />
        ) : (
          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        {copied ? 'Copied' : 'Copy Link'}
      </button>
    </div>
  )
}
