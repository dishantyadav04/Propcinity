'use client';

import { ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FreeBuyerBadgeProps {
  variant?: 'inline' | 'default';
  className?: string;
}

export default function FreeBuyerBadge({ variant = 'default', className }: FreeBuyerBadgeProps) {
  return (
    <div
      className={cn(
        'inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--success)]',
        variant === 'default' &&
          'rounded-[var(--radius-xs)] border border-[var(--success)]/20 bg-[var(--success-light)] px-2.5 py-1',
        className
      )}
    >
      <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="leading-none">100% Free Service for Buyers</span>
    </div>
  );
}
