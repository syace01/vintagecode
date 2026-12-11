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
//
// The four payload groups are also accepted on their own: people copy the part
// that looks like the secret and skip the prefix, and a key that is one prefix
// short of correct is the least useful error message there is.
export function normalizeKey(raw: string): string {
  const flat = raw
    .trim()
    .toUpperCase()
    .replace(/[\s\u2010-\u2015\u2212]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")

  if (/^[A-Z2-9]{5}(-[A-Z2-9]{5}){3}$/.test(flat)) return `VC-${flat}`

  return flat
}
