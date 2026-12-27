import type { Metadata } from 'next'
import { canonicalUrl } from '@/lib/seo'
import { getSiteSettings } from '@/services/site-settings'
import EditableEditorialPage from '@/components/legal/EditableEditorialPage'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'About Propcinity | Buyer-Side Real Estate Intelligence',
  description:
    'Learn how Propcinity helps homebuyers compare RERA-verified properties and home loans with zero buyer brokerage.',
  alternates: { canonical: canonicalUrl('/about') },
}

export default async function AboutPage() {
  const settings = await getSiteSettings()
  return (
    <EditableEditorialPage
      badgeLabel="Your channel partner in Pune"
      title="About Propcinity"
      sanitizedHtml={settings.legalPages.aboutHtml}
      contactEmail={settings.contact.generalEmail}
    />
  )
}
