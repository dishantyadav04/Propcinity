'use client';

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";

const subscribe = () => () => {};

export default function PageLoader() {
  // false during SSR/hydration, true once running in the browser.
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);

  if (!mounted) return null;

  // Portal to <body> so a `space-y-*` parent cannot push the fixed overlay
  // down (and so no ancestor transform can offset it).
  return createPortal(
    <div className="fixed inset-0 z-[100] bg-[var(--background)] flex items-center justify-center">
       <div className="absolute inset-0 bg-gradient-to-b from-[var(--primary)]/5 to-transparent blur-3xl" />
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
        className="relative flex flex-col items-center gap-4"
      >
        <div className="w-16 h-16 bg-gradient-to-br from-[var(--primary)] to-[var(--primary-light)] rounded-[24px] flex items-center justify-center text-white shadow-2xl shadow-[var(--primary-glow)]">
          <span className="font-black text-4xl">P</span>
        </div>
        <motion.div
          animate={{ opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="text-xs font-black uppercase tracking-[0.4em] text-[var(--primary)]"
        >
          Analyzing Data
        </motion.div>
      </motion.div>
    </div>,
    document.body,
  );
}
