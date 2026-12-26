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

interface IosSplashSpec {
  width: number
  height: number
  deviceWidth: number
  deviceHeight: number
  ratio: number
}

const IOS_DEVICE_SPECS: IosSplashSpec[] = [
  { width: 1320, height: 2868, deviceWidth: 440, deviceHeight: 956, ratio: 3 }, // iPhone 16 Pro Max
  { width: 1290, height: 2796, deviceWidth: 430, deviceHeight: 932, ratio: 3 }, // iPhone 14/15 Pro Max, 15/16 Plus
  { width: 1206, height: 2622, deviceWidth: 402, deviceHeight: 874, ratio: 3 }, // iPhone 16 Pro
  { width: 1179, height: 2556, deviceWidth: 393, deviceHeight: 852, ratio: 3 }, // iPhone 14 Pro, 15, 15 Pro, 16
  { width: 1170, height: 2532, deviceWidth: 390, deviceHeight: 844, ratio: 3 }, // iPhone 12/13/14, 12/13 Pro
  { width: 1284, height: 2778, deviceWidth: 428, deviceHeight: 926, ratio: 3 }, // iPhone 12/13 Pro Max, 14 Plus
  { width: 1125, height: 2436, deviceWidth: 375, deviceHeight: 812, ratio: 3 }, // iPhone X/XS/11 Pro, 12/13 mini
  { width: 1242, height: 2688, deviceWidth: 414, deviceHeight: 896, ratio: 3 }, // iPhone XS Max / 11 Pro Max
  { width: 828, height: 1792, deviceWidth: 414, deviceHeight: 896, ratio: 2 },  // iPhone XR / 11
  { width: 750, height: 1334, deviceWidth: 375, deviceHeight: 667, ratio: 2 },  // iPhone SE 2/3, 8
]

/**
 * Native iOS Home Screen PWA launch splash images (light & dark themes)
 * replacing the default solid black launch screen during cold PWA startup.
 */
export const IOS_STARTUP_IMAGES: Array<{ url: string; media?: string }> = [
  { url: '/splash/splash-light-1179x2556.png' },
  ...IOS_DEVICE_SPECS.flatMap(({ width, height, deviceWidth, deviceHeight, ratio }) => [
    {
      url: `/splash/splash-light-${width}x${height}.png`,
      media: `(prefers-color-scheme: light) and (device-width: ${deviceWidth}px) and (device-height: ${deviceHeight}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
    },
    {
      url: `/splash/splash-dark-${width}x${height}.png`,
      media: `(prefers-color-scheme: dark) and (device-width: ${deviceWidth}px) and (device-height: ${deviceHeight}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
    },
  ]),
]
