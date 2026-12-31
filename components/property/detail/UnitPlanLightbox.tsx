'use client'

import Image from 'next/image'
import { X } from 'lucide-react'

interface UnitPlanLightboxProps {
  plan: { src: string; label: string } | null
  onClose: () => void
}

/**
 * Unit plan lightbox mounted instantly (no fade/scale) and composited on its own layer
 * to avoid mobile flicker while the body scroll lock toggles.
 */
export function UnitPlanLightbox({ plan, onClose }: UnitPlanLightboxProps) {
  if (!plan) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${plan.label} unit plan`}
      className="fixed inset-0 z-[200] flex items-center justify-center p-4"
      style={{
        transform: 'translateZ(0)',
        WebkitTransform: 'translateZ(0)',
        backfaceVisibility: 'hidden',
        WebkitBackfaceVisibility: 'hidden',
        willChange: 'transform',
        overscrollBehavior: 'contain',
        touchAction: 'none',
      }}
    >
      <button
        type="button"
        aria-label="Close unit plan overlay"
        onClick={onClose}
        className="fixed inset-0 cursor-default bg-black/90"
      />
      <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-[var(--radius)] bg-[var(--surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3">
          <p className="text-sm font-bold text-[var(--text-primary)]">{plan.label}</p>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-[var(--radius-xs)] p-2 transition-colors hover:bg-[var(--surface-raised)]"
            aria-label="Close unit plan"
          >
            <X className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
          </button>
        </div>
        <div className="p-4 bg-[var(--surface-raised)]">
          <div className="relative w-full h-[70vh]">
            <Image
              src={plan.src}
              alt={`${plan.label} unit plan`}
              fill
              sizes="(max-width: 768px) 92vw, 896px"
              loading="eager"
              className="object-contain rounded-[var(--radius-xs)]"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
