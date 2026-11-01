/**
 * City rules in one place.
 *
 * Propcinity is multi-city, but until a city picker exists we still need a
 * fallback for intents saved before the city field existed. Keep the value in
 * DEFAULT_CITY only — never hardcode 'pune' in scoring or copy.
 */
export const DEFAULT_CITY = 'pune'

/** Trim + lowercase so "Pune", " pune " and "PUNE" compare equal. */
export function normalizeCity(city?: string | null): string {
  return (city ?? '').trim().toLowerCase()
}

/** True when both values name the same city. Missing values fall back to DEFAULT_CITY. */
export function sameCity(a?: string | null, b?: string | null): boolean {
  return normalizeCity(a || DEFAULT_CITY) === normalizeCity(b || DEFAULT_CITY)
}

/** Human-readable city name for copy, e.g. "pune" -> "Pune". */
export function displayCity(city?: string | null): string {
  const value = (city || DEFAULT_CITY).trim()
  if (!value) return ''
  return value.charAt(0).toUpperCase() + value.slice(1)
}
