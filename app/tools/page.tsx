import type { Metadata } from 'next'
import ConsultingCalculators from '@/components/tools/ConsultingCalculators'
import { canonicalUrl } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Home-Buying Calculators — Budget, EMI & Total Cost | Propcinity',
  description:
    'Calculate your realistic Pune home budget, EMI stress-test, and total cost of ownership including Maharashtra stamp duty, registration, and GST.',
  alternates: { canonical: canonicalUrl('/tools') },
}

export default function ToolsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--primary)]">
        Decision Calculators
      </p>
      <h1
        className="mt-3 text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-5xl"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        Run the real numbers before visiting a site.
      </h1>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
        Plan around all-in outlay — stamp duty, registration, GST, and interest-rate buffers — instead of builder headline prices.
      </p>

      <div className="mt-10">
        <ConsultingCalculators />
      </div>
    </div>
  )
}
