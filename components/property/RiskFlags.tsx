import type { RiskFlag, RiskLevel } from '@/lib/finance-engine'

const TONE: Record<RiskFlag['severity'], string> = {
  block: 'border-red-200 bg-red-50 text-red-800',
  warn: 'border-amber-200 bg-amber-50 text-amber-800',
  info: 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]',
}
const LABEL: Record<RiskFlag['severity'], string> = { block: 'Blocker', warn: 'Check', info: 'Note' }

/** Renders RERA and legal flags. Used on the RERA tab and the Finance tab so both always agree. */
export default function RiskFlags({ flags, level }: { flags: RiskFlag[]; level?: RiskLevel }) {
  if (flags.length === 0) return null
  return (
    <ul className="space-y-2" aria-label="Project risk checks" data-level={level}>
      {flags.map((f) => (
        <li key={f.code} className={`flex gap-3 rounded-lg border p-3 text-sm ${TONE[f.severity]}`}>
          <span className="shrink-0 text-[11px] font-black uppercase tracking-wider">{LABEL[f.severity]}</span>
          <span>{f.message}</span>
        </li>
      ))}
    </ul>
  )
}
