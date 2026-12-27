import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Propcinity — Advisor-Led Home Buying in Pune',
    short_name: 'Propcinity',
    description:
      'Advisor-led home buying in Pune: choose an apartment, arrange your home loan, book, and reach possession with one advisor beside you. Buyers pay ₹0.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#F7F5F0',
    theme_color: '#F7F5F0',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
