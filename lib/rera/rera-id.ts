/** Strict Maharashtra RERA registration number shape (e.g. P52100018529, PR52100012345). */
const RERA_NUMBER_RE = /^P(?:\d{11}|[RCMP]\d{13})$/

/** Returns the normalized RERA number when the input is a valid Maharashtra RERA ID, else null. */
export function parseMahaReraNumber(query: string): string | null {
  const candidate = query.trim().toUpperCase()
  return RERA_NUMBER_RE.test(candidate) ? candidate : null
}
