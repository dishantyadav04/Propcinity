'use client';

import { motion } from "framer-motion";
import { SlidersHorizontal } from "lucide-react";
import { UserIntent } from "@/types/user";
import { useEffect, useState } from "react";

import { storage, STORAGE_KEYS } from "@/lib/storage";

export default function PersonalizedWelcome() {
  const [intent, setIntent] = useState<UserIntent | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const saved = storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null);
      if (saved) setIntent(saved);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!intent) return null;

  const budgetLabel = intent.budget?.isOpenMax
    ? 'Open'
    : intent.budget?.max
      ? `₹${(intent.budget.max / 10000000).toFixed(1)} Cr`
      : 'Flexible';

  const purposeLabel = (intent.purpose || 'home').replace(/[_-]/g, ' ');

  return (
    <div className="border-b border-[var(--border)] bg-[var(--surface)] pt-10 pb-7 px-4 sm:px-6">
      <div className="max-w-xl mx-auto space-y-4">
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--primary-strong)]" aria-hidden="true" />
          <span>Match summary</span>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.05 }}
          className="space-y-1.5"
        >
          <h1
            className="text-3xl font-bold text-[var(--text-primary)] leading-tight"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Curated Matches
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Ranked for a{' '}
            <span className="font-mono font-semibold text-[var(--text-primary)]">
              {budgetLabel}
            </span>{' '}
            budget targeting{' '}
            <span className="font-semibold text-[var(--primary-strong)] capitalize">
              {purposeLabel}
            </span>
            .
          </p>
        </motion.div>
      </div>
    </div>
  );
}
