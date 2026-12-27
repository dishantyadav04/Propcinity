import type { Metadata } from 'next'
import { canonicalUrl, serializeJsonLd } from '@/lib/seo'
import LandingPageClient from '@/components/home/LandingPageClient'
import { JOURNEY_STAGES } from '@/components/home/journey-data'

export const metadata: Metadata = {
  title: 'From Shortlist to Keys, With One Advisor Beside You | Propcinity Pune',
  description:
    'Advisor-led home buying in Pune: choose an apartment, arrange your home loan, book with the developer, and reach possession at ₹0 cost to buyers.',
  alternates: { canonical: canonicalUrl('/') },
}

export default function LandingPage() {
  const howToSchema = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: 'How to buy a home in Pune with Propcinity',
    description:
      'Four advisor-led stages from choosing an apartment and arranging finance to booking and reaching possession, at zero cost to buyers.',
    step: JOURNEY_STAGES.map((stage) => ({
      '@type': 'HowToStep',
      position: stage.floorNumber,
      name: stage.title,
      text: `${stage.whatYouDo} ${stage.whatAdvisorDoes}`,
    })),
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(howToSchema) }}
      />
      <LandingPageClient />
    </>
  )
}
