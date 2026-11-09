export const SEO_TITLE_MIN = 30
export const SEO_TITLE_MAX = 60
export const SEO_DESCRIPTION_MIN = 70
export const SEO_DESCRIPTION_MAX = 160

export type SeoLengthStatus = 'empty' | 'short' | 'good' | 'long'

/** Trim, then cut to `max` characters including the ellipsis. */
export function truncateForSearch(text: string, max: number): string {
  const trimmed = text.trim()
  if (trimmed.length <= max) return trimmed
  return `${trimmed.slice(0, max - 1).trimEnd()}…`
}

export function seoLengthStatus(length: number, min: number, max: number): SeoLengthStatus {
  if (length === 0) return 'empty'
  if (length > max) return 'long'
  if (length < min) return 'short'
  return 'good'
}
