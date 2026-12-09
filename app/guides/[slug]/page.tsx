import type { Metadata } from 'next'
import BlogDetailPage, {
  generateMetadata as generateBlogMetadata,
  generateStaticParams as generateBlogStaticParams,
} from '@/app/blogs/[slug]/page'

export const revalidate = 300
export const dynamicParams = true

export async function generateStaticParams() {
  return generateBlogStaticParams()
}

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  return generateBlogMetadata(props)
}

export default async function GuideDetailPage(props: {
  params: Promise<{ slug: string }>
}) {
  return BlogDetailPage(props)
}
