'use client'

import React from 'react'
import Image from 'next/image'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, X, ZoomIn } from 'lucide-react'

export function PlanImageGallery({
  images,
  labels,
  label,
}: {
  images: string[]
  labels?: string[]
  label: string
}) {
  const [lightboxIndex, setLightboxIndex] = React.useState<number | null>(null)

  return (
    <>
      <AnimatePresence>
        {lightboxIndex !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setLightboxIndex(null)}
          >
            <motion.div
              initial={{ scale: 0.92 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.92 }}
              className="relative max-w-3xl w-full bg-white rounded-[var(--radius-lg)] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-5 py-3 border-b border-[var(--border)]">
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  {labels?.[lightboxIndex] ?? label}
                  <span className="ml-2 text-[var(--text-muted)] font-normal text-xs">
                    {lightboxIndex + 1} / {images.length}
                  </span>
                </p>
                <div className="flex items-center gap-2">
                  {images.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxIndex((i) => (i! > 0 ? i! - 1 : images.length - 1))
                        }
                        className="p-2 hover:bg-[var(--surface-raised)] rounded-full text-[var(--text-secondary)]"
                        aria-label="Previous plan"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxIndex((i) => (i! < images.length - 1 ? i! + 1 : 0))
                        }
                        className="p-2 hover:bg-[var(--surface-raised)] rounded-full text-[var(--text-secondary)]"
                        aria-label="Next plan"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(null)}
                    className="p-2 hover:bg-[var(--surface-raised)] rounded-full"
                    aria-label="Close lightbox"
                  >
                    <X className="w-4 h-4 text-[var(--text-secondary)]" />
                  </button>
                </div>
              </div>
              <div className="p-4 bg-[var(--surface-raised)]">
                <div className="relative w-full h-[70vh]">
                  <Image
                    src={images[lightboxIndex]}
                    alt={labels?.[lightboxIndex] ?? label}
                    fill
                    sizes="(max-width: 768px) 92vw, 896px"
                    className="object-contain rounded-[var(--radius-xs)]"
                  />
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex gap-3 overflow-x-auto scrollbar-hide pb-2">
        {images.map((img, idx) => (
          <button
            type="button"
            key={idx}
            aria-label={`Enlarge ${labels?.[idx] ?? `${label} ${idx + 1}`}`}
            className="group relative h-40 w-52 flex-shrink-0 cursor-pointer overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-raised)] text-left"
            onClick={() => setLightboxIndex(idx)}
          >
            <Image
              src={img}
              alt={labels?.[idx] ?? `${label} ${idx + 1}`}
              fill
              sizes="208px"
              className="object-contain p-2 transition-opacity duration-150 group-hover:opacity-90"
            />
            <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/20">
              <div className="flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-white/95 px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] opacity-0 shadow transition-opacity group-hover:opacity-100">
                <ZoomIn className="h-3 w-3" aria-hidden="true" /> Enlarge
              </div>
            </div>
            {labels?.[idx] && (
              <div className="absolute bottom-0 left-0 right-0 truncate bg-[#161513]/75 px-2 py-1 text-xs font-semibold text-white">
                {labels[idx]}
              </div>
            )}
          </button>
        ))}
      </div>
    </>
  )
}
