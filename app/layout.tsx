import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { Suspense } from 'react'
import { Toaster } from 'sonner'
import './globals.css'
import AppChrome from '@/components/layout/AppChrome'
import PageTransition from '@/components/ui/PageTransition'
import ClientLayoutExtras from '@/components/layout/ClientLayoutExtras'
import CookieConsentProvider from '@/components/consent/CookieConsentProvider'
import ConsentGatedGoogle from '@/components/analytics/ConsentGatedGoogle'
import InstallPromptProvider from '@/components/pwa/InstallPromptProvider'
import PostHogProvider from '@/components/analytics/PostHogProvider'
import PostHogPageView from '@/components/analytics/PostHogPageView'
import { canonicalUrl } from '@/lib/seo'

// Fonts are self-hosted (variable woff2) so `next build` never calls Google
// Fonts. Google intermittently answers css2 with extensionless /l/font?kit=…
// URLs that Turbopack's font replacer cannot parse, which failed CI builds at
// random (vercel/next.js#99114). Each family is split into a latin and a
// latin-ext face; globals.css stacks them so ₹ and friends use the real glyphs.
const syneLatin = localFont({
  src: './fonts/syne-latin.woff2',
  weight: '700 800',
  style: 'normal',
  variable: '--font-syne-latin',
  display: 'swap',
  preload: true,
  adjustFontFallback: false,
})

const syneLatinExt = localFont({
  src: './fonts/syne-latin-ext.woff2',
  weight: '700 800',
  style: 'normal',
  variable: '--font-syne-latin-ext',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
})

const jakartaLatin = localFont({
  src: './fonts/plus-jakarta-sans-latin.woff2',
  weight: '400 800',
  style: 'normal',
  variable: '--font-jakarta-latin',
  display: 'swap',
  preload: true,
  adjustFontFallback: false,
})

const jakartaLatinExt = localFont({
  src: './fonts/plus-jakarta-sans-latin-ext.woff2',
  weight: '400 800',
  style: 'normal',
  variable: '--font-jakarta-latin-ext',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
})

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  interactiveWidget: 'resizes-content',
  themeColor: '#FF4500',
}

export const metadata: Metadata = {
  title: {
    default: 'Propcinity — Find the Right Property',
    template: '%s | Propcinity',
  },
  description: 'AI-curated real estate. Zero brokerage. Free for buyers. Match % scoring, RERA verification, and a dedicated channel partner.',
  keywords: ['real estate', 'property', 'zero brokerage', 'buy home'],
  authors: [{ name: 'Propcinity' }],
  creator: 'Propcinity',
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://propcinity.in'),
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Propcinity',
  },
  openGraph: {
    siteName: 'Propcinity',
    title: 'Propcinity — Find the Right Property',
    description: 'AI-curated real estate. Zero brokerage. Match % scoring. Your dedicated channel partner.',
    type: 'website',
    locale: 'en_IN',
    images: [
      {
        url: '/opengraph-image',
        width: 1200,
        height: 630,
        alt: 'Propcinity — Find the Right Property',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Propcinity — Find the Right Property',
    images: ['/opengraph-image'],
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "Propcinity",
    "url": canonicalUrl('/'),
    "description": "Propcinity is a real estate channel partner platform that uses AI to curate property matches for buyers in Pune and negotiates with developers on the buyer's behalf, at no cost to buyers.",
    "areaServed": { "@type": "City", "name": "Pune" },
    "contactPoint": {
      "@type": "ContactPoint",
      "email": "hello@propcinity.in",
      "contactType": "customer service",
      "areaServed": "IN",
      "availableLanguage": ["English", "Hindi", "Marathi"]
    },
    "sameAs": [
      "https://www.instagram.com/propcinity",
      "https://www.linkedin.com/company/propcinity"
    ]
  }

  return (
    <html
      lang="en"
      className={`${syneLatin.variable} ${syneLatinExt.variable} ${jakartaLatin.variable} ${jakartaLatinExt.variable}`}
      suppressHydrationWarning
      data-scroll-behavior="smooth"
    >
      <body className="font-sans bg-[var(--background)] text-[var(--text-primary)] antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }}
        />
        <CookieConsentProvider>
          <ConsentGatedGoogle />
          <InstallPromptProvider>
          <PostHogProvider>
            <Suspense fallback={null}>
              <PostHogPageView />
            </Suspense>
            <AppChrome>
              <PageTransition>
                {children}
              </PageTransition>
            </AppChrome>
            <ClientLayoutExtras />
            <Toaster
              position="bottom-center"
              mobileOffset={{ bottom: 'calc(7.5rem + env(safe-area-inset-bottom, 0px))' }}
              closeButton={true}
              duration={4000}
              toastOptions={{
                style: {
                  borderRadius: 'var(--radius)',
                  fontSize: '13px',
                  fontWeight: '600',
                  padding: '12px 16px',
                },
                classNames: {
                  closeButton: 'bg-transparent border-none text-current opacity-60 hover:opacity-100',
                },
              }}
            />
          </PostHogProvider>
          </InstallPromptProvider>
        </CookieConsentProvider>
      </body>
    </html>
  )
}
