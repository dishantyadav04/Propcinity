import type { Metadata } from 'next'
import { canonicalUrl } from '@/lib/seo'
import { getSiteSettings } from '@/services/site-settings'
import EditableEditorialPage from '@/components/legal/EditableEditorialPage'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Terms & Conditions | Propcinity',
  description: 'Terms and conditions governing use of the Propcinity platform.',
  alternates: { canonical: canonicalUrl('/terms-and-conditions') },
}

export default async function TermsPage() {
  const settings = await getSiteSettings()
  return (
    <EditableEditorialPage
      badgeLabel="Governed by Indian Law"
      title="Terms & Conditions"
      sanitizedHtml={settings.legalPages.termsHtml}
      contactEmail={settings.contact.legalEmail}
      showMetaBar
    />
  )
}
