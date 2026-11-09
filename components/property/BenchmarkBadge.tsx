import type { PriceBenchmark } from '@/lib/price-benchmark'
import { formatINR } from '@/lib/finance-calculations'

const STYLE = {
  below: 'bg-green-50 text-green-800 border-green-200',
  in_line: 'bg-slate-50 text-slate-700 border-slate-200',
  above: 'bg-amber-50 text-amber-800 border-amber-200',
} as const

export default function BenchmarkBadge({ benchmark: b }: { benchmark: PriceBenchmark }) {
  const dir = b.band === 'below' ? 'below' : b.band === 'above' ? 'above' : 'in line with'
  const pct = Math.abs(Math.round(b.deltaPct))
  return (
    <div className={`rounded-lg border p-3 text-sm ${STYLE[b.band]}`}>
      <p className="font-semibold">
        {formatINR(b.projectPpsf)}/sq ft is {b.band === 'in_line' ? 'in line with' : `${pct}% ${dir}`} the {b.scopeLabel} median
        ({formatINR(b.medianPpsf)}/sq ft, {b.peerCount} projects{b.scope === 'city' ? ', city-wide' : ''}).
      </p>
      <p className="mt-1 text-[11px] opacity-80">
        Based on listed prices of projects on Propcinity, not registered sale values. A lower price can reflect location, age or specification.
      </p>
    </div>
  )
}
