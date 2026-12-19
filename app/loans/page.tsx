import type { Metadata } from 'next'
import { canonicalUrl } from '@/lib/seo'
import { getPublishedBlogs } from '@/services/blogs'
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
  const { blogs } = await getPublishedBlogs(1, 24)
  const guides = blogs.filter(isLoanGuideBlog).slice(0, 3)

  return <LoansHubClient guides={guides} />
}
