'use client'

import { useState } from 'react'
import { PhoneCall } from 'lucide-react'
import CallbackRequestSheet from '@/components/conversion/CallbackRequestSheet'

export default function LoanAdvisorCta({
  triggerSource,
  heading = 'Need help planning your home loan?',
  description = 'Talk to an in-house Propcinity advisor for free guidance on eligibility, RERA checks, and matching projects to your budget.',
}: {
  triggerSource: string
  heading?: string
  description?: string
}) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <section className="space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2
              className="text-base font-bold text-[var(--text-primary)] sm:text-lg"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {heading}
            </h2>
            <p className="max-w-2xl text-sm text-[var(--text-secondary)]">{description}</p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#AE2E00]"
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            Talk to a loan advisor
          </button>
        </div>
        <p className="border-t border-[var(--border)] pt-3 text-[11px] leading-snug text-[var(--text-muted)]">
          Estimates only. Calculations use standard Maharashtra tax assumptions and general bank eligibility rules, not a bank sanction or legal/tax advice. Confirm final rates, fees, and terms with your bank and builder.
        </p>
      </section>

      <CallbackRequestSheet
        isOpen={open}
        onClose={() => setOpen(false)}
        triggerSource={triggerSource}
      />
    </>
  )
}
