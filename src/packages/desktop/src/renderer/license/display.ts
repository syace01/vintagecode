// Display helpers for the gate. They are pure so the tests can pin exact answers.

export type Remaining = {
  expired: boolean
  low: boolean
  hours: number
  minutes: number
}

// Under two hours the chip turns red, so the user has time to get a fresh key.
export const LOW_MS = 2 * 3_600_000

// exp is in seconds, as it is inside the lease.
export function remaining(exp: number, now = Date.now()): Remaining {
  const end = exp * 1000
  const ms = Math.max(0, end - now)

  return {
    expired: end <= now,
    low: end > now && ms < LOW_MS,
    hours: Math.floor(ms / 3_600_000),
    minutes: Math.floor((ms % 3_600_000) / 60_000),
  }
}

// A key is read off a screen and typed by hand. Accept lower case, spaces and
// the dash shapes that a phone or a PDF can produce, and give back the form the
// key server stores: upper case, single dashes.
export function normalizeKey(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[\s\u2010-\u2015\u2212]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
}
