import type { Metadata } from 'next'
import { canonicalUrl } from '@/lib/seo'
import { getSiteSettings } from '@/services/site-settings'
import EditableEditorialPage from '@/components/legal/EditableEditorialPage'

export const revalidate = 300

export const metadata: Metadata = {
  title: 'Cookie Policy | Propcinity',
  description: 'How Propcinity uses cookies and local storage and how you can manage preferences.',
  alternates: { canonical: canonicalUrl('/cookies') },
}

export default async function CookiesPage() {
  const settings = await getSiteSettings()
  return (
    <EditableEditorialPage
      badgeLabel="Transparent consent controls"
      badgeTone="success"
      title="Cookie Policy"
      sanitizedHtml={settings.legalPages.cookiesHtml}
      contactEmail={settings.contact.privacyEmail}
      showMetaBar
    />
  )
}
