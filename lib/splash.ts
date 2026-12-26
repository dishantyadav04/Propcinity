export const SPLASH_STORAGE_KEY = 'propcinity_splash_seen'

/** Duration (ms) the splash screen remains fully visible before starting its exit transition. */
export const SPLASH_HOLD_MS = 1400

/** Duration (ms) of the fade/lift exit transition before unmounting. */
export const SPLASH_EXIT_MS = 380

const SKIP_PREFIXES = ['/admin', '/auth']

/**
 * Returns true for routes where the brand splash screen should never interrupt
 * the user (internal admin console and authentication flows).
 */
export function shouldSkipSplashPath(pathname: string): boolean {
  if (!pathname) return false
  return SKIP_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}
