// The weekly count of new keys (UPGRADES.md item 112). A key row holds `created_at` in milliseconds
// and an owner id; only the time is read here, so the answer carries no personal data. Weeks start on
// Monday, 00:00 UTC: one support week, the same in every time zone.

export type WeekCount = { week: string; keys: number }

const DAY = 86_400_000

/** The UTC midnight that starts the week of `ms`. Monday is day 0 of the week. */
export function weekStart(ms: number): number {
  const day = Math.floor(ms / DAY)
  // 1970-01-01 was a Thursday, so day 0 is Thursday: a shift of 3 puts Monday at 0.
  const weekday = (((day + 3) % 7) + 7) % 7

  return (day - weekday) * DAY
}

/** The Monday that starts a week, as `YYYY-MM-DD` in UTC. */
export function weekLabel(week: number): string {
  return new Date(week).toISOString().slice(0, 10)
}

/** Newest week first. `weeks` limits the answer; 0 or less means every week that holds a key. */
export function countByWeek(times: number[], weeks = 12): WeekCount[] {
  const byWeek = new Map<number, number>()

  for (const ms of times) {
    // A missing or broken timestamp is dropped, not counted in a made-up week.
    if (!Number.isFinite(ms) || ms <= 0) continue
    const start = weekStart(ms)
    byWeek.set(start, (byWeek.get(start) ?? 0) + 1)
  }

  const rows = [...byWeek.entries()].sort((a, b) => b[0] - a[0])

  return rows.slice(0, weeks > 0 ? weeks : rows.length).map(([start, keys]) => ({ week: weekLabel(start), keys }))
}
