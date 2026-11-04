// Pure URL-state helpers so the hook stays thin and the default-dropping /
// page-reset rules can be unit tested without a React renderer.

export type UrlStateDefaults = Record<string, string>

/** Merge a patch into the current query string. */
export function mergeUrlState(
  current: URLSearchParams,
  defaults: UrlStateDefaults,
  patch: Record<string, string | undefined>,
): URLSearchParams {
  const next = new URLSearchParams(current.toString())

  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || value === '' || value === defaults[key]) {
      next.delete(key)
    } else {
      next.set(key, value)
    }
  }

  // Changing any filter resets paging unless the patch explicitly sets page.
  if (!('page' in patch)) next.delete('page')

  return next
}

export function toQueryString(params: URLSearchParams): string {
  return params.toString()
}
