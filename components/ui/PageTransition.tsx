'use client';

import { useEffect, useRef, useState } from "react";
import { usePathname, useSelectedLayoutSegment } from "next/navigation";

/**
 * Provides smooth, jank-free page transitions:
 * 1. Resets scroll instantaneously (`behavior: 'instant'`) on route changes so
 *    `html[data-scroll-behavior="smooth"]` never animates a jarring scroll-back fight.
 * 2. Renders a thin top navigation progress bar as soon as an internal link is tapped
 *    so slow/mobile transitions feel immediate and responsive.
 * 3. Plays a subtle GPU-composited fade + lift entrance without leaving a lingering
 *    `transform` containing block (preserving `position: fixed` / `sticky` descendants).
 */
export default function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const topSegment = useSelectedLayoutSegment();
  const [navState, setNavState] = useState<'idle' | 'loading' | 'finishing'>('idle');
  const finishTimerRef = useRef<number | null>(null);
  const failsafeTimerRef = useRef<number | null>(null);

  // Instant scroll reset on route change (overrides html scroll-behavior: smooth)
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  // Complete top progress bar whenever the destination route commits
  useEffect(() => {
    if (failsafeTimerRef.current !== null) {
      window.clearTimeout(failsafeTimerRef.current);
      failsafeTimerRef.current = null;
    }

    const frameId = window.requestAnimationFrame(() => {
      setNavState((current) => {
        if (current !== 'loading') return current;
        finishTimerRef.current = window.setTimeout(() => {
          setNavState('idle');
        }, 220);
        return 'finishing';
      });
    });

    return () => {
      window.cancelAnimationFrame(frameId);
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
    };
  }, [pathname]);

  // Start the subtle top progress bar immediately on internal navigation clicks
  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;

      const rawHref = anchor.getAttribute('href');
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
        return;
      }

      let nextUrl: URL;
      try {
        nextUrl = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (nextUrl.origin !== window.location.origin) return;
      if (nextUrl.pathname === window.location.pathname) return;

      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
      if (failsafeTimerRef.current !== null) {
        window.clearTimeout(failsafeTimerRef.current);
      }

      setNavState('loading');
      // Safety net in case navigation is aborted or intercepted
      failsafeTimerRef.current = window.setTimeout(() => {
        setNavState('idle');
      }, 6000);
    };

    document.addEventListener('click', handleClick, true);
    return () => {
      document.removeEventListener('click', handleClick, true);
      if (failsafeTimerRef.current !== null) {
        window.clearTimeout(failsafeTimerRef.current);
      }
    };
  }, []);

  const progressBar = navState !== 'idle' && (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 right-0 top-0 z-[110] h-[2.5px] overflow-hidden bg-transparent"
    >
      <div
        className={`h-full bg-[var(--primary)] shadow-[0_0_8px_var(--primary)] ${
          navState === 'loading'
            ? 'nav-progress-loading'
            : 'nav-progress-finish'
        }`}
      />
    </div>
  );

  // Admin has its own persistent shell — remounting it on every route change causes flicker.
  if (topSegment === 'admin' || pathname.startsWith('/admin')) {
    return (
      <>
        {progressBar}
        <div className="w-full h-full flex flex-col min-h-0 flex-1">{children}</div>
      </>
    );
  }

  return (
    <>
      {progressBar}
      <div key={pathname} className="page-enter w-full h-full flex flex-col min-h-0 flex-1">
        {children}
      </div>
    </>
  );
}
