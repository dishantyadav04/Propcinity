import type { NextConfig } from 'next'
import { buildApiHeaderRules } from './lib/http-headers-config'
import { getAdminHostname } from './lib/admin-host'
import { getAgentHostname } from './lib/agent-host'
import { getInlineThemeScriptCspHash } from './lib/inline-theme-script'
import { withSentryConfig } from '@sentry/nextjs'
import withSerwistInit from '@serwist/next'

const withSerwist = withSerwistInit({
  swSrc: 'app/sw.ts',
  swDest: 'public/sw.js',
  disable: process.env.NODE_ENV === 'development',
})

const configuredDevOrigins = (process.env.ALLOWED_DEV_ORIGINS?.split(',') ?? ['localhost'])
  .map(s => s.trim())
  .filter(Boolean)

const nextConfig: NextConfig = {
  reactStrictMode: true,

  // api-anything is a Node library that loads its own site specs from disk and must not be bundled.
  serverExternalPackages: ['openai', 'posthog-node', 'api-anything', 'sharp'],

  allowedDevOrigins: Array.from(new Set([...configuredDevOrigins, 'admin.localhost', 'agent.localhost'])),

  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'images.propcinity.in' },
      { protocol: 'https', hostname: 'cdkuhqdpmawbqplhzrob.supabase.co' },
    ],
    // Property images are uploaded once via the admin and rarely change
    // post-publish — 7 days keeps the optimized-image cache warm far longer
    // than Next's default, cutting repeat re-optimization work at the edge.
    minimumCacheTTL: 60 * 60 * 24 * 7,
    // Explicit rather than relying on implicit content negotiation — makes
    // the intent visible in config, and gives a single place to drop AVIF
    // from if it ever causes decode-time issues on older devices.
    formats: ['image/avif', 'image/webp'],
  },

  compress: true,
  productionBrowserSourceMaps: false,

  async redirects() {
    return [
      {
        source: '/terms',
        destination: '/terms-and-conditions',
        permanent: true,
      },
      {
        source: '/privacy',
        destination: '/privacy-policy',
        permanent: true,
      },

      // ── Old project slugs (Google still has these) → current live slugs ────
      { source: '/projects/vtp-volare-hinjewadi',  destination: '/projects/vtp-volare', permanent: true },
      { source: '/projects/vtp-volare-hinjewadi-', destination: '/projects/vtp-volare', permanent: true },
      { source: '/projects/hiranandani-and-krisala-everlyn-hinjewadi',  destination: '/projects/hiranandani-and-krisala-everlyn', permanent: true },
      { source: '/projects/hiranandani-and-krisala-everland-hinjewadi', destination: '/projects/hiranandani-and-krisala-everland', permanent: true },
      { source: '/projects/vtp-monarque-hinjewadi',  destination: '/projects/vtp-monarque', permanent: true },
      { source: '/projects/vtp-monarque-hinjewadi-', destination: '/projects/vtp-monarque', permanent: true },
      { source: '/projects/godrej-aqua-retreat-hinjewadi', destination: '/projects/godrej-aqua-retreat', permanent: true },
      { source: '/projects/shapoorji-joyville-vyomora-hinjewadi', destination: '/projects/shapoorji-joyville-vyomora', permanent: true },
      { source: '/projects/lodha-sylvan-hinjewadi', destination: '/projects/lodha-sylvan', permanent: true },
    ]
  },

  async headers() {
    const isDev = process.env.NODE_ENV === 'development'
    const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || 'https://cdkuhqdpmawbqplhzrob.supabase.co'
    const r2Origin = process.env.NEXT_PUBLIC_R2_PUBLIC_URL?.trim() || 'https://images.propcinity.in'
    const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim() || 'https://ingest.propcinity.in'
    const cartoTileHosts = [
      'https://basemaps.cartocdn.com',
      'https://a.basemaps.cartocdn.com',
      'https://b.basemaps.cartocdn.com',
      'https://c.basemaps.cartocdn.com',
      'https://d.basemaps.cartocdn.com',
    ]

    const uniqueSources = (sources: string[]) => Array.from(new Set(sources.filter(Boolean))).join(' ')

    const inlineThemeScriptHash = getInlineThemeScriptCspHash()
    const sharedCspDirectives = [
      "default-src 'self'",
      // Styles: self + inline (Tailwind / runtime styles)
      "style-src 'self' 'unsafe-inline'",
      // Images: explicit project origins only (no wildcard *.supabase.co / *.r2.dev)
      `img-src ${uniqueSources([
        "'self'",
        'data:',
        'blob:',
        r2Origin,
        'https://images.propcinity.in',
        supabaseOrigin,
        ...cartoTileHosts,
        posthogHost,
        'https://us.i.posthog.com',
        'https://www.googletagmanager.com',
        'https://www.google-analytics.com',
      ])}`,
      // API connections: explicit origins only (Overpass is server-side only)
      `connect-src ${uniqueSources([
        "'self'",
        supabaseOrigin,
        posthogHost,
        'https://us-assets.i.posthog.com',
        'https://us.posthog.com',
        ...cartoTileHosts,
        'https://www.googletagmanager.com',
        'https://tagassistant.google.com',
        'https://www.google-analytics.com',
        'https://analytics.google.com',
        isDev ? 'ws://localhost:*' : '',
      ])}`,
      "font-src 'self' data:",
      `worker-src ${uniqueSources([
        "'self'",
        'blob:',
        posthogHost,
        'https://us-assets.i.posthog.com',
        'https://us.i.posthog.com',
      ])}`,
      "frame-src 'self' https://www.googletagmanager.com https://tagassistant.google.com https://www.youtube.com https://player.vimeo.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ]

    const cspDirectives = [
      // Enforcing CSP keeps 'unsafe-inline' for Next.js static/ISR hydration scripts until
      // Content-Security-Policy-Report-Only telemetry confirms zero violations in production.
      // Note: 'unsafe-eval' is only needed by React dev error stacks, never in production.
      `script-src ${uniqueSources([
        "'self'",
        "'unsafe-inline'",
        isDev ? "'unsafe-eval'" : '',
        'https://www.googletagmanager.com',
        'https://tagassistant.google.com',
        'https://us-assets.i.posthog.com',
        'https://us.i.posthog.com',
        posthogHost,
      ])}`,
      ...sharedCspDirectives,
    ].join('; ')

    // Staged strict CSP rollout (Report-Only): removes 'unsafe-inline' and 'unsafe-eval'
    // from script-src, authorizing only explicit script origins plus the SHA-256 hash of
    // our single pre-hydration theme/splash inline script.
    const strictCspReportOnly = [
      `script-src ${uniqueSources([
        "'self'",
        inlineThemeScriptHash,
        'https://www.googletagmanager.com',
        'https://tagassistant.google.com',
        'https://us-assets.i.posthog.com',
        'https://us.i.posthog.com',
        posthogHost,
      ])}`,
      ...sharedCspDirectives,
    ].join('; ')

    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options',                     value: 'DENY' },
          { key: 'X-Content-Type-Options',              value: 'nosniff' },
          { key: 'Referrer-Policy',                     value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy',                  value: 'camera=(), microphone=(), geolocation=(), payment=()' },
          { key: 'Content-Security-Policy',             value: cspDirectives },
          { key: 'Content-Security-Policy-Report-Only', value: strictCspReportOnly },
          ...(!isDev ? [
            { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }
          ] : []),
        ],
      },
      {
        source: '/(.*)',
        has: [{ type: 'host', value: getAdminHostname() }],
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      {
        source: '/admin/(.*)',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      {
        source: '/(.*)',
        has: [{ type: 'host', value: getAgentHostname() }],
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      {
        source: '/agent/(.*)',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      // NOTE: we intentionally do NOT apply a blanket Cache-Control rule to
      // all of /api/(.*) here anymore. Next.js appends config-level headers
      // alongside whatever a route handler sets rather than letting one
      // replace the other, so a blanket no-store rule here was silently
      // shipping a second, conflicting Cache-Control header on every public
      // route that tried to opt into caching (see lib/http-headers-config.ts
      // for the full explanation and the routes this now covers).
      ...buildApiHeaderRules(),
    ]
  },
}

const configWithPwa =
  process.env.NODE_ENV === 'development' ? nextConfig : withSerwist(nextConfig)

export default withSentryConfig(configWithPwa, {
  org: "propcinity",
  project: "propcinity",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
  tunnelRoute: "/monitoring",
  sourcemaps: {
    deleteSourcemapsAfterUpload: true,
  },
  telemetry: false,

  webpack: {
    automaticVercelMonitors: true,
    treeshake: {
      removeDebugLogging: true,
    },
  },
});