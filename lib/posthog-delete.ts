/**
 * Best-effort PostHog person deletion for GDPR/account-deletion requests.
 *
 * Uses PostHog's bulk-delete endpoint (requires a personal API key with the
 * `person:write` scope). When the key/project id are not configured we skip
 * instead of failing the whole deletion — the database is already scrubbed by
 * then, and Sentry/logs are intentionally left alone.
 */

export type PostHogDeleteConfig = {
  apiKey?: string
  projectId?: string
  host?: string
  fetchImpl?: typeof fetch
}

export type PostHogDeleteResult =
  | { ok: true; skipped?: false }
  | { ok: false; skipped: true }
  | { ok: false; skipped?: false; error: string }

/** Distinct ids worth deleting: the Supabase user id plus any known emails. */
export function buildPostHogDistinctIds(
  userId: string,
  emails: Array<string | null | undefined>,
): string[] {
  const ids = new Set<string>()
  if (userId.trim()) ids.add(userId.trim())
  for (const email of emails) {
    const value = email?.trim()
    if (value) ids.add(value)
  }
  return [...ids]
}

export async function deletePostHogPerson(
  distinctIds: string[],
  config: PostHogDeleteConfig = {},
): Promise<PostHogDeleteResult> {
  const apiKey = config.apiKey ?? process.env.POSTHOG_PERSONAL_API_KEY
  const projectId = config.projectId ?? process.env.POSTHOG_PROJECT_ID
  const host = (config.host ?? process.env.POSTHOG_API_HOST ?? 'https://us.posthog.com').replace(/\/+$/, '')
  const fetchImpl = config.fetchImpl ?? fetch

  if (!apiKey || !projectId) return { ok: false, skipped: true }
  if (distinctIds.length === 0) return { ok: true }

  try {
    const res = await fetchImpl(`${host}/api/projects/${encodeURIComponent(projectId)}/persons/bulk_delete/`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        distinct_ids: distinctIds,
        delete_events: true,
        delete_recordings: true,
      }),
      signal: AbortSignal.timeout(10_000),
    })

    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      return { ok: false, error: `PostHog ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ''}` }
    }
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'PostHog request failed' }
  }
}
