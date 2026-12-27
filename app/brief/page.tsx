import type { Metadata } from 'next'
import UserIntentForm from '@/components/onboarding/UserIntentForm'

export const metadata: Metadata = {
  title: 'Buyer Brief',
  description: 'Build your Pune homebuyer brief to check budget, preferred area, BHK availability, and possession fit without signing up first.',
  robots: { index: false, follow: true },
}

export default function BriefPage() {
  return (
    <div className="min-h-screen bg-[var(--background)] architectural-grid md:-mt-16">
      <UserIntentForm />
    </div>
  )
}
