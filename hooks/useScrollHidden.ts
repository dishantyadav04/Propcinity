'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * True while the user is scrolling DOWN past `minY`; false when scrolling up
 * or near the top. Used to tuck a sticky bar away and bring it back on scroll up.
 */
export function useScrollHidden(enabled: boolean, threshold = 8, minY = 160): boolean {
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    if (!enabled) {
      // Reset on the next frame so this is not a synchronous cascade inside the effect.
      const resetId = requestAnimationFrame(() => setHidden(false));
      return () => cancelAnimationFrame(resetId);
    }
    lastY.current = window.scrollY;
    let ticking = false;

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const delta = y - lastY.current;
        if (Math.abs(delta) >= threshold) {
          setHidden(delta > 0 && y > minY);
          lastY.current = y;
        }
        ticking = false;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [enabled, threshold, minY]);

  return enabled ? hidden : false;
}
