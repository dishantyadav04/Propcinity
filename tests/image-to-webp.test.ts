import { describe, it, expect } from 'vitest'
import {
  computeResizeDimensions,
  computeSavingsPct,
  formatBytes,
  toWebpFilename,
} from '@/lib/image-to-webp'

describe('toWebpFilename', () => {
  it('replaces common extensions and appends .webp when missing', () => {
    expect(toWebpFilename('banner.png')).toBe('banner.webp')
    expect(toWebpFilename('photo.JPEG')).toBe('photo.webp')
    expect(toWebpFilename('tower.1.floorplan.avif')).toBe('tower.1.floorplan.webp')
    expect(toWebpFilename('raw-image')).toBe('raw-image.webp')
    expect(toWebpFilename('')).toBe('image.webp')
  })
})

describe('computeResizeDimensions', () => {
  it('scales down preserving aspect ratio and never upscales', () => {
    expect(computeResizeDimensions(4000, 2000, 2000)).toEqual({ width: 2000, height: 1000 })
    expect(computeResizeDimensions(1200, 2400, 1200)).toEqual({ width: 600, height: 1200 })
    expect(computeResizeDimensions(800, 600, 1920)).toEqual({ width: 800, height: 600 })
    expect(computeResizeDimensions(800, 600, null)).toEqual({ width: 800, height: 600 })
  })
})

describe('formatBytes & computeSavingsPct', () => {
  it('formats sizes cleanly and calculates percentage reduction', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(2.5 * 1024 * 1024)).toBe('2.50 MB')
    expect(computeSavingsPct(1000, 250)).toBe(75)
    expect(computeSavingsPct(0, 100)).toBe(0)
  })
})
