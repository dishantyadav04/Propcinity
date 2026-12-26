/**
 * Pure horizontal-strip helpers for switch-by-arrow navigation.
 * Keeps arrow buttons strictly bounded to valid item indices while allowing
 * free touch/trackpad scrolling on the underlying overflow-x-auto container.
 */

export function clampIndex(index: number, length: number): number {
  if (length <= 0) return 0
  return Math.max(0, Math.min(length - 1, index))
}

export function stepIndex(currentIndex: number, delta: -1 | 1, length: number): number {
  return clampIndex(currentIndex + delta, length)
}

export function clampScrollLeft(targetLeft: number, scrollWidth: number, clientWidth: number): number {
  const maxScroll = Math.max(0, scrollWidth - clientWidth)
  if (!Number.isFinite(targetLeft) || maxScroll <= 0) return 0
  return Math.max(0, Math.min(maxScroll, targetLeft))
}

/**
 * Smoothly centers `item` inside `container` along the horizontal axis ONLY,
 * strictly clamped to [0, scrollWidth - clientWidth] so continuous arrow clicks
 * can never overscroll past the start or end of the strip.
 */
export function centerItemInScrollStrip(
  container: HTMLElement | null | undefined,
  item: HTMLElement | null | undefined,
  behavior: ScrollBehavior = 'smooth',
): void {
  if (!container || !item) return
  const cRect = container.getBoundingClientRect()
  const iRect = item.getBoundingClientRect()
  const rawTarget = container.scrollLeft + (iRect.left - cRect.left) - (cRect.width - iRect.width) / 2
  const clamped = clampScrollLeft(rawTarget, container.scrollWidth, container.clientWidth)
  container.scrollTo({ left: clamped, behavior })
}
