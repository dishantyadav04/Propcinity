import { MetadataRoute } from 'next'
import { PRIVATE_PATHS } from '@/lib/seo'

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://propcinity.in'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // Signed-in-only / private routes. Defined once in lib/seo.ts.
        disallow: [...PRIVATE_PATHS],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
    host: BASE_URL,
  }
}