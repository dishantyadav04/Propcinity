import type { PriceBenchmark } from '@/lib/price-benchmark'
import { formatINR } from '@/lib/finance-calculations'

const STYLE = {
  below: 'bg-[var(--success-light)] text-[var(--success)] border-[var(--success)]/30',
  in_line: 'bg-[var(--background)] text-[var(--text-primary)] border-[var(--border-strong)]',
  above: 'bg-[var(--warning-light)] text-[var(--warning)] border-[var(--warning)]/30',
} as const

export default function BenchmarkBadge({ benchmark: b }: { benchmark: PriceBenchmark }) {
  const dir = b.band === 'below' ? 'below' : b.band === 'above' ? 'above' : 'in line with'
  const pct = Math.abs(Math.round(b.deltaPct))
  return (
    <div className={`rounded-[var(--radius-sm)] border p-3.5 text-sm ${STYLE[b.band]}`}>
      <p className="font-semibold">
        <span className="font-mono">{formatINR(b.projectPpsf)}</span>/sq ft is {b.band === 'in_line' ? 'in line with' : <><span className="font-mono">{pct}%</span> {dir}</>} the {b.scopeLabel} median
        (<span className="font-mono">{formatINR(b.medianPpsf)}</span>/sq ft, {b.peerCount} projects{b.scope === 'city' ? ', city-wide' : ''}).
      </p>
      <p className="mt-1 text-xs text-[var(--text-secondary)]">
        Based on listed prices of projects on Propcinity, not registered sale values. A lower price can reflect location, age or specification.
      </p>
    </div>
  )
}
