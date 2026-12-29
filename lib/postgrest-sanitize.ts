/**
 * Sanitizes free-text user search input before interpolating it into a
 * Supabase PostgREST `.or(...)` filter string (e.g. `col.ilike.%${term}%`).
 *
 * Strips PostgREST structural delimiters (`,`, `(`, `)`, `"`, `'`, `\`),
 * LIKE/ILIKE wildcards (`%`, `_`, `*`), and control characters so user input
 * cannot inject additional filter clauses, break PostgREST grammar, or trigger
 * wildcard amplification.
 */
export function sanitizePostgrestSearch(raw: string | null | undefined, maxLength = 100): string {
  if (!raw) return ''
  return raw
    .replace(/[\u0000-\u001f\u007f,"'()\\/%_*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
}
