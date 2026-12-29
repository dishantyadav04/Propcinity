/// <reference lib="webworker" />
import { defaultCache } from '@serwist/next/worker'
import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist'
import { Serwist, NetworkOnly } from 'serwist'

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined
  }
}

declare const self: ServiceWorkerGlobalScope

const isAdminRequestUrl = (url: URL) =>
  url.hostname.toLowerCase().startsWith('admin.') || url.pathname.startsWith('/admin')

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  // Never cache admin pages or any API response — cached redirects caused a mobile login loop.
  runtimeCaching: [
    {
      matcher: ({ url }) => isAdminRequestUrl(url) || url.pathname.startsWith('/api/'),
      handler: new NetworkOnly(),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: '/offline',
        matcher({ request }) {
          return request.destination === 'document' && !isAdminRequestUrl(new URL(request.url))
        },
      },
    ],
  },
})

serwist.addEventListeners()
