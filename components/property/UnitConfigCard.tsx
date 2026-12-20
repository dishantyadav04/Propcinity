'use client';

import { UnitConfig } from "@/types/project";
import { Project } from "@/types/project";
import { formatINR } from "@/lib/finance-calculations";
import { Maximize, ZoomIn, X, Check } from "lucide-react";
import { useEffect, useState } from "react";
import Image from "next/image";

interface UnitConfigCardProps {
  unit: UnitConfig;
  project: Project;
}

export default function UnitConfigCard({ unit, project }: UnitConfigCardProps) {
  const [floorPlanOpen, setFloorPlanOpen] = useState(false);

  // Defer the body scroll lock so it doesn't land in the same frame as the
  // fixed overlay mount — the cause of the open/close flicker on mobile.
  useEffect(() => {
    if (!floorPlanOpen) return;

    const originalOverflow = document.body.style.overflow;
    const frame = window.requestAnimationFrame(() => {
      document.body.style.overflow = 'hidden';
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFloorPlanOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [floorPlanOpen]);

  return (
    <>
      {/* Floor plan lightbox — instant mount on a composited layer (no fade or
          scale) so opening/closing doesn't flicker. */}
      {floorPlanOpen && unit.floorPlan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${unit.type} floor plan`}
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
            onClick={() => setFloorPlanOpen(false)}
            aria-label="Close floor plan backdrop"
            className="fixed inset-0 z-0 cursor-default bg-black/90"
          />
          <div
            className="relative z-10 max-w-2xl w-full bg-[var(--surface)] rounded-[var(--radius)] border border-[var(--border-strong)] overflow-hidden shadow-[var(--shadow-lg)]"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
              <div>
                <p className="font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>{unit.type} Floor Plan</p>
                <p className="text-xs text-[var(--text-muted)]"><span className="font-mono">{unit.area}</span> sq.ft · {unit.facing?.join(', ')}</p>
              </div>
              <button
                type="button"
                onClick={() => setFloorPlanOpen(false)}
                className="p-2 hover:bg-[var(--surface-raised)] rounded-[var(--radius-xs)] transition-colors duration-150"
                aria-label="Close floor plan"
              >
                <X className="w-5 h-5 text-[var(--text-secondary)]" aria-hidden="true" />
              </button>
            </div>
            <div className="p-5 bg-[var(--background)]">
              <div className="relative w-full h-[min(70vh,500px)]">
                <Image
                  src={unit.floorPlan}
                  alt={`${unit.type} floor plan`}
                  fill
                  sizes="(max-width: 768px) 90vw, 672px"
                  loading="eager"
                  className="object-contain rounded-[var(--radius-xs)]"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius)]
        overflow-hidden flex flex-col shadow-[var(--shadow-sm)]">

        {/* Floor plan preview — shown if floorPlan URL exists */}
        {unit.floorPlan ? (
          <button
            type="button"
            onClick={() => setFloorPlanOpen(true)}
            className="relative block w-full h-40 bg-[var(--background)] border-b border-[var(--border)] overflow-hidden cursor-pointer group text-left"
          >
            <Image
              src={unit.floorPlan}
              alt={`${unit.type} floor plan`}
              fill
              sizes="(max-width: 768px) 100vw, 33vw"
              className="object-contain p-2"
            />
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/15 transition-colors duration-150
              flex items-center justify-center">
              <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150
                flex items-center gap-1.5 bg-[var(--surface-dark)] text-white
                px-3 py-1.5 rounded-[var(--radius-xs)] text-xs font-semibold">
                <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                View Floor Plan
              </span>
            </div>
          </button>
        ) : (
          <div className="h-32 bg-[var(--background)] border-b border-[var(--border)] flex flex-col items-center justify-center
            text-[var(--text-muted)] gap-2">
            <Maximize className="w-5 h-5" aria-hidden="true" />
            <p className="text-xs font-semibold">Floor plan TBA</p>
          </div>
        )}

        {/* Content */}
        <div className="p-5 space-y-4 flex-1">
          {/* Header: type + price */}
          <div className="flex items-start justify-between gap-3">
            <div>
              <h4 className="text-base font-bold text-[var(--text-primary)]" style={{ fontFamily: 'var(--font-display)' }}>{unit.type}</h4>
              <p className="text-xs text-[var(--text-muted)] mt-0.5"><span className="font-mono">{unit.area}</span> sq.ft carpet area</p>
            </div>
            <div className="text-right flex-shrink-0">
              <p className="font-mono text-base font-semibold text-[var(--primary-strong)]">{formatINR(unit.price)}</p>
              {unit.priceIsPlus && (
                <p className="text-xs text-[var(--text-muted)]">+</p>
              )}
              <p className="font-mono text-xs text-[var(--text-muted)]">
                ~{formatINR(unit.pricePerSqFt)}{unit.priceIsPlus ? '+' : ''}/sqft
              </p>
            </div>
          </div>

          {/* Stats row */}
          <div className="grid grid-cols-1 gap-3 border-t border-[var(--border)] pt-3">
            <div className="flex items-center gap-2.5">
              <Maximize className="w-4 h-4 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
              <div>
                <p className="text-xs text-[var(--text-muted)] font-medium">Carpet area</p>
                <p className="font-mono text-xs font-semibold text-[var(--text-primary)]">{unit.area} sqft</p>
              </div>
            </div>
          </div>

          {/* Facing chips */}
          {unit.facing && unit.facing.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {unit.facing.map(f => (
                <span key={f}
                  className="px-2 py-0.5 bg-[var(--background)] border border-[var(--border)]
                    rounded-[var(--radius-xs)] text-xs font-medium text-[var(--text-secondary)]">
                  {f} facing
                </span>
              ))}
            </div>
          )}

          {/* Highlights */}
          {unit.highlights && unit.highlights.length > 0 && (
            <div className="space-y-1.5">
              {unit.highlights.slice(0, 3).map(h => (
                <p key={h} className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[var(--success)] flex-shrink-0" aria-hidden="true" />
                  <span>{h}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
