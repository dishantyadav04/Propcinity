import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { Suspense } from 'react'
import { Toaster } from 'sonner'
import './globals.css'
import AppChrome from '@/components/layout/AppChrome'
import PageTransition from '@/components/ui/PageTransition'
import ClientLayoutExtras from '@/components/layout/ClientLayoutExtras'
import SplashScreen from '@/components/layout/SplashScreen'
import CookieConsentProvider from '@/components/consent/CookieConsentProvider'
import ConsentGatedGoogle from '@/components/analytics/ConsentGatedGoogle'
import InstallPromptProvider from '@/components/pwa/InstallPromptProvider'
import PostHogProvider from '@/components/analytics/PostHogProvider'
import PostHogPageView from '@/components/analytics/PostHogPageView'
import { canonicalUrl } from '@/lib/seo'
import { IOS_STARTUP_IMAGES } from '@/lib/splash'

// Fonts are self-hosted (variable woff2) so `next build` never calls Google
// Fonts (see vercel/next.js#99114). Each family is split into latin and
// latin-ext faces; globals.css stacks them so ₹ (U+20B9) renders in the real face.
const bricolageLatin = localFont({
  src: './fonts/bricolage-grotesque-latin.woff2',
  weight: '500 800',
  style: 'normal',
  variable: '--font-bricolage-latin',
  display: 'swap',
  preload: true,
  adjustFontFallback: false,
})

const bricolageLatinExt = localFont({
  src: './fonts/bricolage-grotesque-latin-ext.woff2',
  weight: '500 800',
  style: 'normal',
  variable: '--font-bricolage-latin-ext',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
})

const hankenLatin = localFont({
  src: './fonts/hanken-grotesk-latin.woff2',
  weight: '400 700',
  style: 'normal',
  variable: '--font-hanken-latin',
  display: 'swap',
  preload: true,
  adjustFontFallback: false,
})

const hankenLatinExt = localFont({
  src: './fonts/hanken-grotesk-latin-ext.woff2',
  weight: '400 700',
  style: 'normal',
  variable: '--font-hanken-latin-ext',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
})

const jetbrainsLatin = localFont({
  src: './fonts/jetbrains-mono-latin.woff2',
  weight: '400 600',
  style: 'normal',
  variable: '--font-jetbrains-latin',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
})

const jetbrainsLatinExt = localFont({
  src: './fonts/jetbrains-mono-latin-ext.woff2',
  weight: '400 600',
  style: 'normal',
  variable: '--font-jetbrains-latin-ext',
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
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F7F5F0' },
    { media: '(prefers-color-scheme: dark)', color: '#121110' },
  ],
}

export const metadata: Metadata = {
  title: {
    default: 'Propcinity — From Shortlist to Keys in Pune',
    template: '%s | Propcinity',
  },
  description: 'Advisor-led home buying in Pune. Choose an apartment, arrange your home loan, book, and reach possession with one advisor beside you. Buyers pay ₹0.',
  keywords: ['pune real estate', 'home buying advisor pune', 'zero brokerage', 'maharera verified flats'],
  authors: [{ name: 'Propcinity' }],
  creator: 'Propcinity',
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://propcinity.in'),
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Propcinity',
    startupImage: IOS_STARTUP_IMAGES,
  },
  openGraph: {
    siteName: 'Propcinity',
    title: 'Propcinity — From Shortlist to Keys in Pune',
    description: 'Choose an apartment, arrange your home loan, book, and reach possession in Pune with one advisor beside you. Buyers pay ₹0.',
    type: 'website',
    locale: 'en_IN',
    images: [
      {
        url: '/opengraph-image',
        width: 1200,
        height: 630,
        alt: 'Propcinity — From shortlist to keys, with one advisor beside you',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Propcinity — From Shortlist to Keys in Pune',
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
    "description": "Propcinity is an advisor-led home buying platform for Pune. One dedicated advisor helps buyers choose an apartment, arrange a home loan, book with the developer, and reach possession — at zero cost to buyers.",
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
      className={`${bricolageLatin.variable} ${bricolageLatinExt.variable} ${hankenLatin.variable} ${hankenLatinExt.variable} ${jetbrainsLatin.variable} ${jetbrainsLatinExt.variable}`}
      suppressHydrationWarning
      data-scroll-behavior="smooth"
    >
      <body className="font-sans bg-[var(--background)] text-[var(--text-primary)] antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[999] focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-[var(--radius-xs)] focus:bg-[var(--primary-strong)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-[var(--shadow-lg)]"
        >
          Skip to main content
        </a>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('propcinity_theme');var prefersDark=t===null&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches;if(t==='dark'||prefersDark){document.documentElement.classList.add('dark');document.documentElement.setAttribute('data-theme','dark');}var p=location.pathname;var h=location.hostname.toLowerCase();if(sessionStorage.getItem('propcinity_splash_seen')==='1'||h.indexOf('admin.')===0||h.indexOf('agent.')===0||p==='/admin'||p.indexOf('/admin/')===0||p==='/agent'||p.indexOf('/agent/')===0||p==='/auth'||p.indexOf('/auth/')===0){document.documentElement.setAttribute('data-splash','done');}}catch(e){}})();`,
          }}
        />
        <SplashScreen />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema).replace(/</g, '\\u003c') }}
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
              offset={{ bottom: '20px' }}
              mobileOffset={{
                bottom: 'calc(4.75rem + env(safe-area-inset-bottom, 0px))',
                left: '16px',
                right: '16px',
              }}
              closeButton={true}
              duration={3000}
              toastOptions={{
                style: {
                  background: 'var(--surface)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-strong)',
                  boxShadow: 'var(--shadow-md)',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '13px',
                  fontWeight: '600',
                  padding: '10px 14px',
                },
                classNames: {
                  closeButton: 'bg-[var(--surface)] border border-[var(--border-strong)] text-[var(--text-secondary)] opacity-80 hover:opacity-100',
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
