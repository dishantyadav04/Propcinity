import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  IOS_STARTUP_IMAGES,
  SPLASH_EXIT_MS,
  SPLASH_HOLD_MS,
  SPLASH_STORAGE_KEY,
  shouldSkipSplashPath,
} from '@/lib/splash'

describe('splash screen config', () => {
  it('skips admin and auth routes', () => {
    expect(shouldSkipSplashPath('/admin')).toBe(true)
    expect(shouldSkipSplashPath('/admin/projects')).toBe(true)
    expect(shouldSkipSplashPath('/auth')).toBe(true)
    expect(shouldSkipSplashPath('/auth/signin')).toBe(true)
  })

  it('allows public buyer routes', () => {
    expect(shouldSkipSplashPath('/')).toBe(false)
    expect(shouldSkipSplashPath('/explore')).toBe(false)
    expect(shouldSkipSplashPath('/projects/lodha-belmondo')).toBe(false)
    expect(shouldSkipSplashPath('/loans')).toBe(false)
    expect(shouldSkipSplashPath('/about')).toBe(false)
  })

  it('keeps splash duration concise and non-blocking', () => {
    expect(SPLASH_STORAGE_KEY).toBe('propcinity_splash_seen')
    expect(SPLASH_HOLD_MS).toBeGreaterThanOrEqual(800)
    expect(SPLASH_HOLD_MS).toBeLessThanOrEqual(2000)
    expect(SPLASH_EXIT_MS).toBeGreaterThanOrEqual(200)
    expect(SPLASH_EXIT_MS).toBeLessThanOrEqual(600)
  })

  it('references existing light and dark iOS PWA startup splash PNGs', () => {
    expect(IOS_STARTUP_IMAGES.length).toBeGreaterThan(10)
    for (const entry of IOS_STARTUP_IMAGES) {
      const diskPath = join(process.cwd(), 'public', entry.url.replace(/^\//, ''))
      expect(existsSync(diskPath), `Missing startup image: ${entry.url}`).toBe(true)
    }
  })
})
