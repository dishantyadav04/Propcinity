import type { Metadata } from 'next'
import { canonicalUrl } from '@/lib/seo'
import { getSiteSettings } from '@/services/site-settings'
import EditableEditorialPage from '@/components/legal/EditableEditorialPage'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Privacy Policy | Propcinity',
  description: 'How Propcinity collects, uses, and protects your personal data under DPDPA 2023.',
  alternates: { canonical: canonicalUrl('/privacy-policy') },
}

export default async function PrivacyPage() {
  const settings = await getSiteSettings()
  return (
    <EditableEditorialPage
      badgeLabel="DPDPA 2023 Compliant"
      badgeTone="success"
      title="Privacy Policy"
      sanitizedHtml={settings.legalPages.privacyHtml}
      contactEmail={settings.contact.privacyEmail}
      showMetaBar
    />
  )
}
