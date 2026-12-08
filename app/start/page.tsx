import type { Metadata } from 'next'
import DecisionProfileStepper from '@/components/onboarding/DecisionProfileStepper'

export const metadata: Metadata = {
  title: 'Build Your Decision Profile | Propcinity Consulting',
  description:
    'Answer a few focused questions to calculate your realistic Pune home budget and get a curated shortlist of 5 to 10 verified projects.',
  robots: { index: false, follow: false },
}

export default function StartProfilePage() {
  return <DecisionProfileStepper />
}
