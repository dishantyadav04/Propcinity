export function formatReraDate(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Not reported'
  const d = new Date(isoDate)
  if (Number.isNaN(d.getTime())) return isoDate
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d)
}

export function formatInrCrores(amountInr: number): string {
  if (!Number.isFinite(amountInr)) return '—'
  const cr = amountInr / 10_000_000
  if (Math.abs(cr) >= 1) {
    return `Rs ${cr.toFixed(2)} Cr`
  }
  const lakh = amountInr / 100_000
  return `Rs ${lakh.toFixed(2)} L`
}

export function formatReraNumber(n: number): string {
  return new Intl.NumberFormat('en-IN').format(n)
}

/** Dossier UI aliases (ported from PropLedger) — keep existing Rera* names intact. */
export const formatDate = formatReraDate
export const formatNumber = formatReraNumber

export function computePossessionDelta(originalIso: string, revisedIso: string): {
  isKnown: boolean
  isExtended: boolean
  months: number
  label: string
} {
  if (!originalIso || !revisedIso) {
    return { isKnown: false, isExtended: false, months: 0, label: 'Not reported' }
  }
  const orig = new Date(originalIso)
  const rev = new Date(revisedIso)
  if (Number.isNaN(orig.getTime()) || Number.isNaN(rev.getTime())) {
    return { isKnown: false, isExtended: false, months: 0, label: 'Not reported' }
  }
  const diffDays = Math.round((rev.getTime() - orig.getTime()) / (1000 * 60 * 60 * 24))
  if (diffDays <= 0) {
    return { isKnown: true, isExtended: false, months: 0, label: 'On Original Schedule' }
  }
  const months = Math.max(1, Math.round(diffDays / 30.44))
  if (months >= 12) {
    const yrs = (months / 12).toFixed(1).replace(/\.0$/, '')
    return { isKnown: true, isExtended: true, months, label: `Extended (+${yrs} yr${yrs === '1' ? '' : 's'})` }
  }
  return { isKnown: true, isExtended: true, months, label: `Extended (+${months} mo)` }
}

export function formatRelativeSync(iso: string | null): string {
  if (!iso) return 'Sync date unavailable'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return (
    formatReraDate(iso) +
    ' ' +
    new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit' }).format(d)
  )
}
