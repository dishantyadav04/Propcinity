import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { PUBLIC_STATIC_PATHS, PRIVATE_PATHS, NOINDEX_PATHS } from '@/lib/seo'

const APP_DIR = path.resolve(process.cwd(), 'app')

// Every static (non-dynamic) page.tsx route, e.g. "/about", "/auth/signin".
function collectStaticRoutes(dir: string, base = ''): string[] {
  const routes: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name.startsWith('[') || entry.name.startsWith('_') || entry.name.startsWith('@')) continue
      // Route groups like (marketing) don't add a URL segment.
      const nextBase = entry.name.startsWith('(') ? base : `${base}/${entry.name}`
      routes.push(...collectStaticRoutes(full, nextBase))
    } else if (entry.name === 'page.tsx') {
      routes.push(base === '' ? '/' : base)
    }
  }
  return routes
}

const isUnder = (route: string, prefix: string) => route === prefix || route.startsWith(prefix + '/')

describe('SEO route coverage', () => {
  const routes = collectStaticRoutes(APP_DIR)

  it('every static page is either in the sitemap, private (robots), or noindex', () => {
    const unclassified = routes.filter((r) => {
      if (r === '/') return false // homepage is always in the sitemap
      if ((PUBLIC_STATIC_PATHS as readonly string[]).includes(r)) return false
      if (PRIVATE_PATHS.some((p) => isUnder(r, p))) return false
      if (NOINDEX_PATHS.some((p) => isUnder(r, p))) return false
      return true
    })
    expect(
      unclassified,
      `New static page(s) not classified: ${unclassified.join(', ')}. ` +
        'Add each to PUBLIC_STATIC_PATHS (sitemap) or PRIVATE_PATHS / NOINDEX_PATHS in lib/seo.ts.'
    ).toEqual([])
  })

  it('every PUBLIC_STATIC_PATHS entry is a real page (no dead URLs in the sitemap)', () => {
    const missing = (PUBLIC_STATIC_PATHS as readonly string[]).filter((p) => !routes.includes(p))
    expect(missing, `Sitemap lists paths with no page.tsx: ${missing.join(', ')}`).toEqual([])
  })
})
