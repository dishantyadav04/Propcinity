import type { Metadata } from 'next'
import { canonicalUrl } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Frequently Asked Questions — Propcinity',
  description: "Is Propcinity free? How do advisors work? How do you check fit and RERA? Clear answers about Propcinity's Pune home-buying platform.",
  alternates: {
    canonical: canonicalUrl('/faq'),
  },
}

export default function FAQLayout({ children }: { children: React.ReactNode }) {
  return children
}
