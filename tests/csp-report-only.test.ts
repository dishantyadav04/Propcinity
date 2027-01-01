import { describe, it, expect } from 'vitest'
import { createHash } from 'node:crypto'
import {
  INLINE_THEME_AND_SPLASH_SCRIPT,
  getInlineThemeScriptCspHash,
} from '@/lib/inline-theme-script'

describe('inline theme script CSP hash', () => {
  it('computes the exact SHA-256 CSP source expression for the pre-hydration script', () => {
    const expected = `'sha256-${createHash('sha256')
      .update(INLINE_THEME_AND_SPLASH_SCRIPT, 'utf8')
      .digest('base64')}'`

    expect(getInlineThemeScriptCspHash()).toBe(expected)
    expect(INLINE_THEME_AND_SPLASH_SCRIPT).toContain('propcinity_theme')
    expect(INLINE_THEME_AND_SPLASH_SCRIPT).toContain('data-splash')
  })
})
