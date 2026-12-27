import type { Metadata } from 'next'
import { canonicalUrl } from '@/lib/seo'
import { getPublishedBlogs } from '@/services/blogs'
import { getSiteSettings } from '@/services/site-settings'
import { isLoanGuideBlog } from '@/lib/loans-helpers'
import LoansHubClient from '@/components/loans/LoansHubClient'

export const revalidate = 600

export const metadata: Metadata = {
  title: 'Home Loans: Compare Interest Rates, EMI & Eligibility | Propcinity',
  description:
    'Compare indicative home loan interest rates, monthly EMI, processing fees, eligibility criteria, and RERA-aware home loan guides.',
  alternates: {
    canonical: canonicalUrl('/loans'),
  },
}

export default async function LoansHubPage() {
  const [{ blogs }, settings] = await Promise.all([
    getPublishedBlogs(1, 24),
    getSiteSettings(),
  ])
  const guides = blogs.filter(isLoanGuideBlog).slice(0, 3)

  return (
    <LoansHubClient
      guides={guides}
      loanRules={settings.loanRules}
      loanFaqs={settings.loanFaqs}
      loanDocChecklist={settings.loanDocChecklist}
    />
  )
}
