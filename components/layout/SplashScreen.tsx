'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { usePathname, useSelectedLayoutSegment } from 'next/navigation'
import {
  SPLASH_EXIT_MS,
  SPLASH_HOLD_MS,
  SPLASH_STORAGE_KEY,
  shouldSkipSplashPath,
} from '@/lib/splash'

type SplashPhase = 'visible' | 'exiting' | 'hidden'

/**
 * Layered architectural city skyline silhouette anchored to the bottom horizon.
 * Centered composition (x=460..980) stays balanced on narrow mobile screens
 * while seamlessly extending across full desktop viewports.
 */
function CitySkylineSilhouette() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 select-none overflow-hidden"
    >
      {/* Warm horizon glow behind the center skyline */}
      <div
        className="mx-auto h-44 w-[min(94vw,780px)] translate-y-24 rounded-full blur-3xl opacity-85 dark:opacity-80"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(255, 69, 0, 0.24) 0%, rgba(255, 106, 51, 0.08) 52%, transparent 78%)',
        }}
      />

      <svg
        viewBox="0 0 1440 260"
        preserveAspectRatio="xMidYMax slice"
        className="relative block h-[185px] w-full sm:h-[215px] md:h-[245px]"
        role="presentation"
      >
        {/* Distant background city skyline layer */}
        <g className="splash-skyline-back text-[#161513]/[0.14] dark:text-[#3A3530]/60">
          <path
            fill="currentColor"
            d="M0 260 L0 186 L42 186 L42 142 L94 142 L94 176 L128 176 L128 106 L176 92 L176 164 L216 164 L216 126 L264 126 L264 156 L306 156 L306 86 L342 86 L342 74 L360 74 L360 86 L388 86 L388 158 L434 158 L434 122 L494 122 L494 150 L536 150 L536 74 L582 74 L582 62 L598 62 L598 74 L616 74 L616 146 L652 146 L652 96 L706 78 L706 140 L748 140 L748 64 L804 64 L804 134 L846 134 L846 98 L912 98 L912 152 L958 152 L958 84 L1018 102 L1018 154 L1068 154 L1068 118 L1132 118 L1132 162 L1176 162 L1176 90 L1234 90 L1234 146 L1286 146 L1286 112 L1348 112 L1348 168 L1392 168 L1392 136 L1440 136 L1440 260 Z"
          />
        </g>

        {/* Foreground architectural city skyline silhouette */}
        <g className="splash-skyline-front">
          {/* Primary silhouette fill: deep ink on light canvas, rim-lit obsidian on dark canvas */}
          <path
            className="fill-[#161513] stroke-[#161513]/20 dark:fill-[#1C1A17] dark:stroke-[#F5F2EC]/45"
            strokeWidth="1.5"
            strokeLinejoin="miter"
            d="M0 260 L0 206 L54 206 L54 160 L70 160 L70 148 L102 148 L102 160 L118 160 L118 198 L146 198 L146 112 L212 94 L212 178 L254 178 L254 126 L270 126 L270 106 L310 106 L310 126 L326 126 L326 192 L372 192 L372 132 L405 132 L405 98 L410 98 L410 132 L444 132 L444 206 L478 206 L478 162 L494 162 L494 148 L534 148 L534 196 L562 196 L562 94 L574 94 L574 78 L586 78 L586 94 L604 94 L604 78 L616 78 L616 94 L628 94 L628 184 L668 184 L668 120 L682 120 L682 80 L696 80 L696 54 L706 54 L706 24 L710 24 L710 54 L720 54 L720 80 L734 80 L734 120 L748 120 L748 178 L792 178 L792 88 L862 110 L862 190 L896 190 L896 134 L912 134 L912 116 L948 116 L948 134 L964 134 L964 204 L1006 204 L1006 108 L1022 108 L1022 92 L1058 92 L1058 108 L1074 108 L1074 174 L1122 174 L1122 124 L1138 124 L1138 110 L1174 110 L1174 124 L1190 124 L1190 188 L1244 188 L1244 114 L1318 136 L1318 164 L1376 164 L1376 196 L1440 196 L1440 260 Z"
          />

          {/* Subtle architectural window slits — restrained warm accents on key towers */}
          <g className="fill-[#FAF9F6]/40 dark:fill-[#F5E6D3]/50">
            {/* Left focal tower */}
            <rect x="576" y="110" width="14" height="3" rx="0.5" />
            <rect x="598" y="110" width="14" height="3" rx="0.5" />
            <rect x="576" y="124" width="14" height="3" rx="0.5" />
            <rect x="598" y="138" width="14" height="3" rx="0.5" />
            <rect x="576" y="152" width="14" height="3" rx="0.5" />
            {/* Centerpiece tower */}
            <rect x="698" y="92" width="20" height="3" rx="0.5" />
            <rect x="688" y="132" width="16" height="3" rx="0.5" />
            <rect x="712" y="132" width="16" height="3" rx="0.5" />
            <rect x="688" y="146" width="16" height="3" rx="0.5" />
            <rect x="712" y="160" width="16" height="3" rx="0.5" />
            <rect x="688" y="174" width="40" height="3" rx="0.5" />
            {/* Right diagonal tower */}
            <rect x="806" y="118" width="18" height="3" rx="0.5" />
            <rect x="832" y="132" width="16" height="3" rx="0.5" />
            <rect x="806" y="146" width="18" height="3" rx="0.5" />
            <rect x="806" y="160" width="42" height="3" rx="0.5" />
            {/* Outer desktop towers */}
            <rect x="276" y="140" width="28" height="3" rx="0.5" />
            <rect x="276" y="154" width="14" height="3" rx="0.5" />
            <rect x="1024" y="124" width="28" height="3" rx="0.5" />
            <rect x="1038" y="138" width="14" height="3" rx="0.5" />
            <rect x="1142" y="140" width="28" height="3" rx="0.5" />
          </g>

          {/* Signature Propcinity vermilion beacon accents */}
          <g className="fill-[#FF4500] dark:fill-[#FF6A33]">
            <circle cx="708" cy="24" r="2.8" />
            <rect x="698" y="64" width="20" height="3" rx="0.5" />
            <rect x="576" y="138" width="14" height="3" rx="0.5" />
            <rect x="832" y="146" width="16" height="3" rx="0.5" />
          </g>
        </g>
      </svg>

      {/* Crisp Propcinity vermilion horizon baseline */}
      <div className="splash-horizon h-[3px] w-full bg-gradient-to-r from-transparent via-[var(--primary)] to-transparent opacity-95" />
    </div>
  )
}

export default function SplashScreen() {
  const pathname = usePathname()
  const topSegment = useSelectedLayoutSegment()
  const skipForSegment = topSegment === 'admin' || topSegment === 'auth'
  const [phase, setPhase] = useState<SplashPhase>(skipForSegment ? 'hidden' : 'visible')
  const exitTimerRef = useRef<number | null>(null)
  const holdTimerRef = useRef<number | null>(null)
  const initialPathnameRef = useRef(pathname)

  const dismiss = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
    setPhase((current) => {
      if (current !== 'visible') return current
      exitTimerRef.current = window.setTimeout(() => {
        try {
          document.documentElement.setAttribute('data-splash', 'done')
        } catch {
          // Ignore DOM write issues
        }
        setPhase('hidden')
      }, SPLASH_EXIT_MS)
      return 'exiting'
    })
  }, [])

  useEffect(() => {
    const alreadyDone =
      skipForSegment ||
      document.documentElement.getAttribute('data-splash') === 'done' ||
      shouldSkipSplashPath(initialPathnameRef.current)

    if (alreadyDone) {
      const frameId = window.requestAnimationFrame(() => setPhase('hidden'))
      return () => window.cancelAnimationFrame(frameId)
    }

    try {
      sessionStorage.setItem(SPLASH_STORAGE_KEY, '1')
    } catch {
      // sessionStorage may be blocked in strict private browsing modes
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    holdTimerRef.current = window.setTimeout(
      () => {
        dismiss()
      },
      reducedMotion ? 850 : SPLASH_HOLD_MS,
    )

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        dismiss()
      }
    }
    window.addEventListener('keydown', onKeyDown)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current)
      }
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current)
      }
    }
  }, [dismiss, skipForSegment])

  if (skipForSegment || phase === 'hidden') return null

  const isExiting = phase === 'exiting'

  return (
    <div
      id="propcinity-splash"
      role="status"
      aria-live="polite"
      aria-label="Welcome to Propcinity"
      onClick={dismiss}
      className={`splash-failsafe fixed inset-0 z-[120] flex flex-col items-center justify-center overflow-hidden bg-[var(--background)] transition-all duration-[380ms] ease-out ${
        isExiting
          ? 'pointer-events-none opacity-0 -translate-y-2'
          : 'cursor-pointer opacity-100 translate-y-0'
      }`}
    >
      {/* Subtle architectural drafting grid backdrop */}
      <div
        aria-hidden="true"
        className="architectural-grid pointer-events-none absolute inset-0 opacity-60 dark:opacity-20"
      />

      {/* Centered Propcinity brand lockup (unoptimized direct PNGs paint immediately on frame 0) */}
      <div className="splash-logo-in relative z-10 flex flex-col items-center px-6 pb-28 text-center sm:pb-36">
        <span className="inline-flex items-center">
          <Image
            src="/logo.png"
            alt="Propcinity"
            width={1044}
            height={125}
            priority
            unoptimized
            className="h-8 w-auto select-none object-contain dark:hidden sm:h-10 md:h-11"
          />
          <Image
            src="/logo-light.png"
            alt="Propcinity"
            width={1044}
            height={125}
            priority
            unoptimized
            className="hidden h-8 w-auto select-none object-contain dark:block sm:h-10 md:h-11"
          />
        </span>

        <p className="mt-4 font-mono text-[11px] font-semibold uppercase tracking-[0.26em] text-[var(--text-muted)] sm:text-xs">
          Find the Right Property
        </p>

        {/* Minimal architectural progress bar */}
        <div
          aria-hidden="true"
          className="mt-6 h-[2px] w-28 overflow-hidden rounded-full bg-[var(--border-strong)] sm:w-32"
        >
          <div className="splash-progress h-full w-full bg-[var(--primary)]" />
        </div>
      </div>

      {/* Bottom city skyline silhouette */}
      <CitySkylineSilhouette />
    </div>
  )
}
