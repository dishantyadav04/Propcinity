import type { Metadata } from 'next'
import UserIntentForm from '@/components/onboarding/UserIntentForm'

export const metadata: Metadata = {
  title: 'Buyer Brief',
  description: 'Build your 60-second Pune homebuyer brief to score residential projects by Match % without signing up first.',
  robots: { index: false, follow: true },
}

export default function BriefPage() {
  return (
    <div className="min-h-screen bg-[var(--background)] architectural-grid md:-mt-16">
      <UserIntentForm />
    </div>
  )
}
