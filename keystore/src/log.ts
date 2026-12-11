// A token that may appear in a log line: its first 6 characters and an ellipsis. Support can match a
// report to one gate attempt, and a line so written cannot be replayed.
const SHOWN = 6

export function redactToken(token: string) {
  const clean = token.trim()

  // A value with 12 or fewer characters is hidden whole. Showing 6 of 8 characters is most of the
  // secret, not a hint of it, so the short case keeps nothing.
  if (clean.length <= SHOWN * 2) return "…"

  return `${clean.slice(0, SHOWN)}…`
}
