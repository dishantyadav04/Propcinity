import type { RiskFlag, RiskLevel } from '@/lib/finance-engine'

const TONE: Record<RiskFlag['severity'], string> = {
  block: 'border-[var(--danger)]/30 bg-[var(--danger-light)] text-[var(--danger)]',
  warn: 'border-[var(--warning)]/30 bg-[var(--warning-light)] text-[var(--warning)]',
  info: 'border-[var(--border)] bg-[var(--background)] text-[var(--text-secondary)]',
}
const LABEL: Record<RiskFlag['severity'], string> = { block: 'Blocker', warn: 'Check', info: 'Note' }

/** Renders RERA and legal flags. Used on the RERA tab and the Finance tab so both always agree. */
export default function RiskFlags({ flags, level }: { flags: RiskFlag[]; level?: RiskLevel }) {
  if (flags.length === 0) return null
  return (
    <ul className="space-y-2" aria-label="Project risk checks" data-level={level}>
      {flags.map((f) => (
        <li key={f.code} className={`flex items-baseline gap-3 rounded-[var(--radius-sm)] border p-3 text-sm ${TONE[f.severity]}`}>
          <span className="shrink-0 text-xs font-bold">{LABEL[f.severity]}</span>
          <span>{f.message}</span>
        </li>
      ))}
    </ul>
  )
}
