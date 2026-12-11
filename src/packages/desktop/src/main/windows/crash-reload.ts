/**
 * A renderer can die for a reason that fixes itself — a lost GPU process, a page that ran out of memory while
 * rendering. One quiet reload saves the person the dialog; a crash that comes straight back is not that, so a
 * second crash inside the window goes to the dialog and a loop never starts.
 */
export const CRASH_RELOAD_WINDOW_MS = 60_000

/** A reload cannot fix these: the app is closing, or the process was killed on purpose. */
const IGNORED = new Set(["clean-exit", "killed"])

export type CrashReload = (details: { reason?: string; now?: number }) => boolean

/**
 * Answers true when this crash should be reloaded quietly. Each answer of true is remembered for the window,
 * so the caller gets at most one quiet reload per minute.
 */
export function createCrashReload(options: {
  reload: () => void
  now?: () => number
  windowMs?: number
}): CrashReload {
  const now = options.now ?? Date.now
  const windowMs = options.windowMs ?? CRASH_RELOAD_WINDOW_MS
  let last: number | undefined

  return (details) => {
    if (details.reason && IGNORED.has(details.reason)) return false
    const at = details.now ?? now()

    if (last !== undefined && at - last < windowMs) return false
    last = at
    options.reload()

    return true
  }
}
