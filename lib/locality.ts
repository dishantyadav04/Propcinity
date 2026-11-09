/** Lowercase and collapse punctuation so "SUS, Pune" and "sus pune" compare equal. */
export const normalizePlace = (s?: string | null) =>
  (s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/**
 * True when `name` appears inside `location` as a whole phrase.
 * Whole-phrase matching keeps "Sus" from matching "Business Bay".
 */
export function placeMentions(location: string | null | undefined, name: string): boolean {
  const target = normalizePlace(name)
  if (!target) return false
  return ` ${normalizePlace(location)} `.includes(` ${target} `)
}

/** A locality page is worth indexing once it has at least two listed projects. */
export function isLocalityIndexable(projectCount: number): boolean {
  return projectCount >= 2
}
