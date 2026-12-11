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

/**
 * The network comes back: a failure that only said "offline" is no longer true, so it is cleared and the card
 * works again without a restart. Any other failure still stands — a rejected key does not become good because
 * the cable is back.
 */
export function clearOfflineFailure(
  state: { code?: string; error: string },
  offlineCode: string,
): { code?: string; error: string } {
  return state.code === offlineCode ? { code: undefined, error: "" } : state
}

// Support asks for a short code, not the whole sentence. The server's own error word becomes the
// code when it gave one (`no_seats` -> `E-NO_SEATS`), and a local step names its own when it did not.
export function errorCode(word: string): string {
  const flat = word
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")

  return `E-${flat || "GATE"}`
}

// The chip counts down, but a countdown cannot say whether the key ends before or after the
// next gate, or when the user will be back at the machine. The expiry date is read in the
// local zone and with the local clock, so it matches the clock in the taskbar.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export type Expiry = { month: string; day: string; time: string }

export function expiryParts(exp: number): Expiry {
  const at = new Date(exp * 1000)
  if (!Number.isFinite(at.getTime())) return { month: "—", day: "—", time: "—" }

  return {
    month: MONTHS[at.getMonth()] ?? "—",
    day: String(at.getDate()),
    time: `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`,
  }
}

// A status answer is good for 30 seconds: a double click, or a gate resumed after a restart, must
// not spend a second round trip, and the ladder itself changes at most once a day.
export const STATUS_TTL_MS = 30_000

export function statusFresh(at: number, now = Date.now()): boolean {
  if (!Number.isFinite(at) || at <= 0) return false

  const age = now - at
  return age >= 0 && age < STATUS_TTL_MS
}

// The chip can say when the lease last checked out. A time from today needs no day; an older one
// does, so a key that has not been checked for a week does not look fresh.
export function checkedLabel(at: number, now = Date.now()): string {
  if (!Number.isFinite(at) || at <= 0) return ""

  const then = new Date(at)
  if (!Number.isFinite(then.getTime())) return ""

  const time = `${String(then.getHours()).padStart(2, "0")}:${String(then.getMinutes()).padStart(2, "0")}`

  if (then.toDateString() === new Date(now).toDateString()) return time

  return `${MONTHS[then.getMonth()] ?? "—"} ${then.getDate()}, ${time}`
}

// A device name is typed by the person who owns the machine and shown back to them, so it is kept
// on one line, trimmed, and short enough for the row beside the device id.
export const NAME_MAX = 40

export function cleanDeviceName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, NAME_MAX)
    .trim()
}

// A lease can only be checked against the clock on this machine, so a wrong clock, or a network
// that went away just as the key ran out, would cost the user a gate for nothing. A lease that
// fails as expired still opens the app until 24 hours after the last check that passed.
export const GRACE_MS = 24 * 3_600_000

// Time left in that window, capped at the window itself so a clock moved backwards cannot buy more
// than a day. No stored check, or a window that is spent, answers 0.
export function graceLeft(checkedAt: number | undefined, now = Date.now()): number {
  if (!checkedAt || !Number.isFinite(checkedAt) || checkedAt <= 0) return 0

  const left = checkedAt + GRACE_MS - now

  return left > 0 ? Math.min(left, GRACE_MS) : 0
}

// A day's notice is enough to finish one more gate before the key ends, and a countdown of a few
// hours is not: under a day the chip offers a fresh key as well as showing the time left.
export const WARN_MS = 24 * 3_600_000

export function expiringSoon(exp: number, now = Date.now()): boolean {
  const end = exp * 1000
  return end > now && end - now < WARN_MS
}

// The gate opens a browser page and the key arrives by a poll, so both need a network. The
// browser's onLine flag is a hint, not a fact: a captive portal still reports online, and a
// platform can report offline while a request would work. So only a certain "offline" stops the
// gate, and the button works again once the flag flips back.
export function canStartGate(onLine: boolean | undefined): boolean {
  return onLine !== false
}

// The gate runs one network step at a time: the device check when it opens, the key check when a
// key is activated. A second step while one runs would spend the key twice or open a second gate,
// so the card blocks the buttons and says which step holds them.
export type GatePhase = "checking" | "locked" | "waiting" | "activating" | "ready"

export function checkRunning(phase: GatePhase): "checking" | "activating" | undefined {
  return phase === "checking" || phase === "activating" ? phase : undefined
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
