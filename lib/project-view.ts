/**
 * Per-project view tracking helpers.
 *
 * Views are first-party: one row per project per UTC day in
 * project_daily_stats. Keeping the bot matcher and day-gap filling pure makes
 * them testable without a database.
 */

const BOT_PATTERN = /bot|crawler|spider|crawl|slurp|bingpreview|facebookexternalhit|headless|lighthouse|pingdom|uptime|monitor|preview/i

export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent) return true
  return BOT_PATTERN.test(userAgent)
}

export type DailyViews = { day: string; views: number }

/** UTC day key (`YYYY-MM-DD`) used by the table's `day` column. */
export function utcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/**
 * Fill missing days with zero so a 30-day chart has exactly 30 points.
 * `rows` may arrive unordered; the output is oldest → newest.
 */
export function fillDailyViews(
  rows: DailyViews[],
  days: number,
  now: Date = new Date(),
): DailyViews[] {
  const byDay = new Map(rows.map((row) => [row.day, row.views]))
  const out: DailyViews[] = []
  const safeDays = Math.max(1, Math.floor(days))

  for (let offset = safeDays - 1; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset))
    const day = utcDayKey(date)
    out.push({ day, views: Math.max(0, byDay.get(day) ?? 0) })
  }

  return out
}
