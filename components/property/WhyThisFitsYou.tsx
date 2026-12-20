'use client';

import { Project, UnitConfig } from "@/types/project";
import { UserIntent } from "@/types/user";
import { generateFitReasons } from "@/services/fit-analysis";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  BadgeCheck,
  Building,
  Check,
  Home,
  IndianRupee,
  MapPin,
  Target,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

import { storage, STORAGE_KEYS } from "@/lib/storage";

/**
 * Explicit map keeps the icon bundle small — fit-analysis returns icon names
 * as data, so we resolve only the icons it can emit.
 */
const REASON_ICONS: Record<string, LucideIcon> = {
  IndianRupee,
  MapPin,
  Home,
  Building,
  BadgeCheck,
  Check,
  AlertTriangle: TriangleAlert,
};

interface WhyThisFitsYouProps {
  project: Project;
  matchedUnit?: UnitConfig;
  variant: 'card' | 'detail';
  mismatch?: string | null;
  /** Hide the internal heading when a parent section already renders one. */
  hideTitle?: boolean;
}

export default function WhyThisFitsYou({ project, matchedUnit, variant, mismatch, hideTitle = false }: WhyThisFitsYouProps) {
  const [intent, setIntent] = useState<UserIntent | null>(null);

  useEffect(() => {
    const savedIntent = storage.get<UserIntent | null>(STORAGE_KEYS.USER_INTENT, null);
    if (savedIntent) {
      setIntent(savedIntent);
    }
  }, []);

  if (variant === 'card' && mismatch) {
    return (
      <div className="flex items-start gap-1.5 text-xs font-medium text-[var(--warning)]">
        <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Heads up: {mismatch}</span>
      </div>
    );
  }

  if (!intent) return null;

  const analysis = generateFitReasons(project, matchedUnit || null, intent);

  if (variant === 'card') {
    return (
      <div className="flex items-start gap-1.5 text-xs font-medium text-[var(--text-muted)]">
        <Target className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{analysis.headline}</span>
      </div>
    );
  }

  return (
    <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[var(--radius)] p-5 space-y-4">
      {!hideTitle && (
        <h3 className="text-lg font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
          Why This Fits You
        </h3>
      )}
      
      <p className="text-[var(--text-primary)] font-semibold text-sm">
        {analysis.headline}
      </p>

      <div className="space-y-3">
        {analysis.reasons.map((reason, i) => {
          const Icon = REASON_ICONS[reason.icon] ?? Target;
          const colorClass = 
            reason.strength === 'strong' ? 'text-[var(--success)]' : 
            reason.strength === 'moderate' ? 'text-[var(--warning)]' : 
            'text-[var(--text-muted)]';

          return (
            <motion.div 
              key={i}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="flex items-center gap-3"
            >
              <div className={cn("p-1.5 rounded-[var(--radius-xs)] bg-[var(--background)] border border-[var(--border)]", colorClass)}>
                <Icon className="w-4 h-4" aria-hidden="true" />
              </div>
              <span className="text-sm text-[var(--text-secondary)]">{reason.text}</span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
