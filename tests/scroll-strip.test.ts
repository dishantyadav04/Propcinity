import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  centerItemInScrollStrip,
  clampIndex,
  clampScrollLeft,
  stepIndex,
} from '@/lib/scroll-strip'

describe('scroll-strip helpers', () => {
  it('clamps indices strictly to [0, length - 1]', () => {
    expect(clampIndex(-5, 4)).toBe(0)
    expect(clampIndex(0, 4)).toBe(0)
    expect(clampIndex(2, 4)).toBe(2)
    expect(clampIndex(99, 4)).toBe(3)
    expect(clampIndex(3, 0)).toBe(0)
  })

  it('steps left/right without overshooting past either end on repeated clicks', () => {
    let idx = 0
    idx = stepIndex(idx, -1, 3)
    expect(idx).toBe(0)

    idx = stepIndex(idx, 1, 3)
    expect(idx).toBe(1)
    idx = stepIndex(idx, 1, 3)
    expect(idx).toBe(2)
    // Repeated right clicks stay pinned at the last index
    idx = stepIndex(idx, 1, 3)
    idx = stepIndex(idx, 1, 3)
    expect(idx).toBe(2)
  })

  it('clamps scrollLeft strictly within [0, scrollWidth - clientWidth]', () => {
    expect(clampScrollLeft(-120, 800, 300)).toBe(0)
    expect(clampScrollLeft(250, 800, 300)).toBe(250)
    expect(clampScrollLeft(999, 800, 300)).toBe(500)
    // Non-overflowing strip always stays at 0
    expect(clampScrollLeft(100, 280, 300)).toBe(0)
  })

  it('centers an item inside a scroll container without overscrolling', () => {
    const scrollTo = vi.fn()
    const container = {
      scrollLeft: 400,
      scrollWidth: 800,
      clientWidth: 300,
      getBoundingClientRect: () => ({ left: 0, width: 300 }),
      scrollTo,
    } as unknown as HTMLElement

    const lastItem = {
      getBoundingClientRect: () => ({ left: 320, width: 120 }),
    } as unknown as HTMLElement

    centerItemInScrollStrip(container, lastItem)
    expect(scrollTo).toHaveBeenCalledWith({ left: 500, behavior: 'smooth' })
  })
})

describe('dark logo, arrow switching, and lazy loading wiring', () => {
  it('renders light logo in dark mode via dark:hidden / dark:block', () => {
    const logoSrc = readFileSync(
      resolve(process.cwd(), 'components/brand/BrandLogo.tsx'),
      'utf8',
    )
    expect(logoSrc).toContain('dark:hidden')
    expect(logoSrc).toContain('dark:block')
    expect(logoSrc).toContain('/logo-light.png')
    expect(logoSrc).toContain('/favicon-mark-light.png')
  })

  it('uses switch-by-item arrows in FinanceTab instead of fixed-pixel scrollBy', () => {
    const financeSrc = readFileSync(
      resolve(process.cwd(), 'components/property/FinanceTab.tsx'),
      'utf8',
    )
    expect(financeSrc).not.toContain('scrollUnitsBy')
    expect(financeSrc).not.toContain('scrollFinanceTabsBy')
    expect(financeSrc).not.toContain('scrollOffersBy')
    expect(financeSrc).toContain('selectUnit(')
    expect(financeSrc).toContain('stepOffer(')
  })

  it('lazy-loads FinanceTab, ReraSection, LocationSection, and Explore pagination', () => {
    const detailSrc = readFileSync(
      resolve(process.cwd(), 'components/property/ProjectDetailClient.tsx'),
      'utf8',
    )
    expect(detailSrc).toContain('<LazySection forceMount={forceMountFinance}')
    expect(detailSrc).toContain('<LazySection forceMount={forceMountRera}')
    expect(detailSrc).toContain('import("@/components/map/LocationSection")')

    const exploreSrc = readFileSync(
      resolve(process.cwd(), 'components/property/ExploreClient.tsx'),
      'utf8',
    )
    expect(exploreSrc).toContain('IntersectionObserver')
    expect(exploreSrc).toContain('loadMoreSentinelRef')
  })
})
