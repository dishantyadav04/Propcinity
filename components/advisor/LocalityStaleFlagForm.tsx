'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import Button from '@/components/ui/Button'

interface LocalityStaleFlagFormProps {
  locality: string
}

export default function LocalityStaleFlagForm({ locality }: LocalityStaleFlagFormProps) {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [sourceUrl, setSourceUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const submit = async () => {
    if (note.trim().length < 5) {
      toast.error('Please enter a brief note describing what changed.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/advisor/locality-stale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          city: 'Pune',
          locality,
          note: note.trim(),
          suggested_source_url: sourceUrl.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(data?.error ?? 'Could not submit report')
        return
      }
      toast.success('Flagged for admin freshness review')
      setNote('')
      setSourceUrl('')
      setOpen(false)
    } finally {
      setSubmitting(false)
    }
  }

  if (!open) {
    return (
      <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>
        Flag stale data
      </Button>
    )
  }

  return (
    <div className="mt-3 space-y-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)]/40 p-3">
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        placeholder="What changed on the ground? (e.g. DP road opened, metro station delayed)"
        className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-2 text-xs text-[var(--text-primary)]"
      />
      <input
        type="url"
        value={sourceUrl}
        onChange={(e) => setSourceUrl(e.target.value)}
        placeholder="Optional reference URL (PMC, MahaRERA, PMRDA)"
        className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
      />
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" onClick={() => void submit()} disabled={submitting}>
          {submitting ? 'Submitting...' : 'Submit flag'}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  )
}
