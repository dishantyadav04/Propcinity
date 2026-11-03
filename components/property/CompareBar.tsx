'use client';

import { useState, useEffect, useId, useRef } from "react";
import Image from "next/image";
import { Project } from "@/types/project";
import { X, Scale, ArrowRight, Trash2, ChevronUp, ChevronDown } from "lucide-react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { formatINR } from "@/lib/finance-calculations";
import { usePathname } from "next/navigation";

import { storage, STORAGE_KEYS } from "@/lib/storage";

const MAX_COMPARE = 5;

export default function CompareBar() {
  const [compareItems, setCompareItems] = useState<Project[]>([]);
  const [isExpanded, setIsExpanded] = useState(true);
  const [isScrolled, setIsScrolled] = useState(false);
  const pathname = usePathname();
  const lastScrollY = useRef(0);
  const panelId = useId();

  useEffect(() => {
    const load = () => {
      const items = storage.get<Project[]>(STORAGE_KEYS.COMPARE_ITEMS, []);
      setCompareItems(items);
    };
    load();
    window.addEventListener('compareUpdated', load);
    return () => window.removeEventListener('compareUpdated', load);
  }, []);

  // Auto-collapse when user scrolls down, expand when scrolls up
  useEffect(() => {
    const handleScroll = () => {
      const currentY = window.scrollY;
      if (currentY > lastScrollY.current + 20 && currentY > 100) {
        setIsExpanded(false); // scrolling down — collapse
        setIsScrolled(true);
      } else if (currentY < lastScrollY.current - 20) {
        setIsScrolled(false);
      }
      lastScrollY.current = currentY;
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const removeItem = (id: string) => {
    const updated = compareItems.filter(item => item.id !== id);
    storage.set(STORAGE_KEYS.COMPARE_ITEMS, updated);
    setCompareItems(updated);
    window.dispatchEvent(new Event('compareUpdated'));
  };

  const clearAll = () => {
    storage.set(STORAGE_KEYS.COMPARE_ITEMS, []);
    setCompareItems([]);
    window.dispatchEvent(new Event('compareUpdated'));
  };

  // Don't show on compare page itself
  if (pathname === '/compare') return null;

  const statusMessage = compareItems.length === 0
    ? 'Compare list is empty'
    : `${compareItems.length} project${compareItems.length !== 1 ? 's' : ''} in compare`;

  // Keep the status region mounted even when the bar is empty, so removing the
  // last project is still announced.
  return (
    <>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {statusMessage}
      </p>
      {compareItems.length > 0 && (
      <div className="fixed bottom-16 md:bottom-0 left-0 right-0 z-[60] flex justify-center px-2 sm:px-4 pb-2">
      <motion.div
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        style={{ transformOrigin: 'bottom center' }}
        className="w-full max-w-3xl"
      >
        {/* Collapsed pill — shown when scrolled down */}
        <AnimatePresence mode="wait">
          {!isExpanded ? (
            <motion.button
              key="pill"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => setIsExpanded(true)}
              aria-expanded={false}
              aria-label={`Expand compare bar, ${statusMessage}`}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-5
                bg-[var(--surface-dark)] text-white rounded-full shadow-2xl
                border border-white/10 text-sm font-black"
            >
              <Scale className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
              {compareItems.length} project{compareItems.length !== 1 ? 's' : ''} in compare
              <ChevronUp className="w-4 h-4 text-white/60" aria-hidden="true" />
            </motion.button>
          ) : (
            <motion.div
              key="bar"
              id={panelId}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              style={{ transformOrigin: 'bottom center' }}
              className="bg-white/97 backdrop-blur-xl border border-[var(--border)]
                shadow-2xl rounded-[var(--radius-lg)] overflow-hidden"
            >
              {/* Header row */}
              <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--border)]">
                <div className="flex items-center gap-2">
                  <Scale className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
                  <span className="text-xs font-black text-[var(--text-primary)]">
                    Compare ({compareItems.length}/{MAX_COMPARE})
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button onClick={clearAll}
                    type="button"
                    aria-label="Clear all projects from compare"
                    title="Clear all"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-strong)]
                      bg-[var(--surface)] text-[var(--text-secondary)] transition-colors
                      hover:border-[var(--danger)] hover:bg-[var(--danger-light)] hover:text-[var(--danger)]
                      focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--danger)]">
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button onClick={() => setIsExpanded(false)}
                    type="button"
                    aria-label="Collapse compare bar"
                    aria-expanded={isExpanded}
                    aria-controls={panelId}
                    title="Collapse"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-strong)]
                      bg-[var(--surface)] text-[var(--text-secondary)] transition-colors
                      hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]
                      focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary-strong)]">
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Content */}
              <div className="p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                {/* Project slots */}
                <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide w-full sm:flex-1 min-w-0 pb-1 sm:pb-0">
                  <AnimatePresence mode="popLayout">
                    {compareItems.map(item => {
                      const minPrice = (item.unitConfigs || []).length
                        ? Math.min(...item.unitConfigs.map(u => u.price)) : 0;
                      return (
                        <motion.div key={item.id} layout
                          initial={{ opacity: 0, scale: 0.92 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.92 }}
                          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                          className="flex-shrink-0 flex items-center gap-2 bg-[var(--surface-raised)]
                            border border-[var(--border)] rounded-[var(--radius-xs)] px-2.5 py-1.5 pr-7 relative">
                          <div className="w-7 h-7 rounded overflow-hidden bg-[var(--border)] flex-shrink-0 relative">
                            {item.images?.[0] && (
                              <Image
                                src={item.images[0]}
                                alt={item.name}
                                fill
                                className="object-cover"
                                sizes="28px"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[var(--text-primary)] truncate max-w-[90px]">{item.name}</p>
                            <p className="text-xs text-[var(--primary-strong)] font-black">{formatINR(minPrice)}</p>
                          </div>
                          <button onClick={() => removeItem(item.id)}
                            aria-label={`Remove ${item.name} from compare`}
                            className="absolute right-1 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center
                              rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--danger-light)] hover:text-[var(--danger)]">
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </motion.div>
                      );
                    })}

                    {/* Show ONE empty slot if below max */}
                    {compareItems.length < MAX_COMPARE && (
                      <Link href="/explore"
                        className="flex-shrink-0 flex items-center gap-1 px-3 py-2
                          border border-dashed border-[var(--border-strong)] rounded-[var(--radius-xs)]
                          text-xs font-bold text-[var(--text-muted)] hover:border-[var(--primary-strong)]
                          hover:text-[var(--primary-strong)] transition-colors whitespace-nowrap">
                        + Add
                      </Link>
                    )}
                  </AnimatePresence>
                </div>

                {/* Compare button — always visible */}
                <Link
                  href="/compare"
                  aria-disabled={compareItems.length < 2}
                  tabIndex={compareItems.length < 2 ? -1 : undefined}
                  className={`flex-shrink-0 w-full sm:w-auto flex items-center justify-center gap-1.5
                    px-4 py-3 sm:py-2.5 rounded-[var(--radius)] font-black text-sm transition-all ${
                    compareItems.length >= 2
                      ? 'bg-[var(--primary-strong)] text-white shadow-[var(--shadow-primary)] hover:opacity-90'
                      : 'bg-[var(--surface-raised)] text-[var(--text-muted)] pointer-events-none'
                  }`}>
                  <span>Compare</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>

              {compareItems.length < 2 && (
                <p className="text-xs text-[var(--text-muted)] text-center pb-3 px-4 font-medium">
                  Add {2 - compareItems.length} more project{compareItems.length === 1 ? '' : 's'} to compare
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
      </div>
      )}
    </>
  );
}
