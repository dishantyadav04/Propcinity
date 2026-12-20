'use client';

import { CheckCircle2, AlertTriangle } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface InsightsPanelProps {
  pros: string[];
  cons: string[];
  variant: 'card' | 'detail' | 'compare';
}

export default function InsightsPanel({ pros, cons, variant }: InsightsPanelProps) {
  const displayCons = cons.length > 0 ? cons : ["Insufficient data for risk assessment"];

  if (variant === 'card') {
    return (
      <div className="flex flex-col gap-1.5">
        {pros.slice(0, 2).map((pro, i) => (
          <div key={i} className="flex items-center gap-1.5 text-xs text-[var(--success)] bg-[var(--success-light)] px-2.5 py-1.5 rounded-[var(--radius-xs)] border border-[var(--success)]/20 w-full">
            <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
            <span className="line-clamp-1">{pro}</span>
          </div>
        ))}
        {displayCons.slice(0, 1).map((con, i) => (
          <div key={i} className="flex items-center gap-1.5 text-xs text-[var(--danger)] bg-[var(--danger-light)] px-2.5 py-1.5 rounded-[var(--radius-xs)] border border-[var(--danger)]/20 w-full">
            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
            <span className="line-clamp-1">{con}</span>
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'detail') {
    return (
      <div className="space-y-5">
        <h3 className="text-lg font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>
          What We Found
        </h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-[var(--success)]">The positives</p>
            <div className="space-y-2">
              {pros.map((pro, i) => (
                <motion.div 
                  key={i}
                  initial={{ opacity: 0, x: -10 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="flex items-start gap-3 bg-[var(--success-light)]/70 border border-[var(--success)]/20 rounded-[var(--radius-xs)] p-3"
                >
                  <CheckCircle2 className="w-4 h-4 text-[var(--success)] mt-0.5 shrink-0" aria-hidden="true" />
                  <span className="text-sm text-[var(--text-primary)]">{pro}</span>
                </motion.div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold text-[var(--danger)]">Potential risks</p>
            <div className="space-y-2">
              {displayCons.map((con, i) => (
                <motion.div 
                  key={i}
                  initial={{ opacity: 0, x: -10 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="flex items-start gap-3 bg-[var(--danger-light)]/70 border border-[var(--danger)]/20 rounded-[var(--radius-xs)] p-3"
                >
                  <AlertTriangle className="w-4 h-4 text-[var(--danger)] mt-0.5 shrink-0" aria-hidden="true" />
                  <span className="text-sm text-[var(--text-primary)]">{con}</span>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'compare') {
    return (
      <div className="space-y-4">
        <div className="space-y-2">
          {pros.slice(0, 3).map((pro, i) => (
            <div key={i} className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)] shrink-0" />
              <span className="line-clamp-1">{pro}</span>
            </div>
          ))}
        </div>
        <div className="space-y-2">
          {displayCons.slice(0, 3).map((con, i) => (
            <div key={i} className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <AlertTriangle className="w-3.5 h-3.5 text-[var(--danger)] shrink-0" />
              <span className="line-clamp-1">{con}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
}
