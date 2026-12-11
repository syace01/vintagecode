/**
 * A renderer can die for a reason that fixes itself — a lost GPU process, a page that ran out of memory while
 * rendering. One quiet reload saves the person the dialog; a crash that comes straight back is not that, so a
 * second crash inside the window goes to the dialog and a loop never starts.
 *
 * A reload can also fail in silence: the page never finishes loading and the window stays blank. A reload that
 * does not report back in time is treated as a crash that needs the dialog.
 */
export const CRASH_RELOAD_WINDOW_MS = 60_000

/** How long a quiet reload may take before the window is treated as blank. */
export const CRASH_RELOAD_STUCK_MS = 20_000

/** A reload cannot fix these: the app is closing, or the process was killed on purpose. */
const IGNORED = new Set(["clean-exit", "killed"])

export type CrashReload = {
  /** Answers true when this crash should be reloaded quietly. */
  crash: (details: { reason?: string; now?: number }) => boolean
  /** The page finished loading, so the quiet reload worked. */
  loaded: () => void
}

export function createCrashReload(options: {
  reload: () => void
  /** The reload never came back; the caller should show what it shows for a crash. */
  onStuck: () => void
  now?: () => number
  windowMs?: number
  stuckAfterMs?: number
  schedule?: (callback: () => void, ms: number) => unknown
  cancel?: (handle: unknown) => void
}): CrashReload {
  const now = options.now ?? Date.now
  const windowMs = options.windowMs ?? CRASH_RELOAD_WINDOW_MS
  const stuckAfterMs = options.stuckAfterMs ?? CRASH_RELOAD_STUCK_MS
  const schedule = options.schedule ?? ((callback, ms) => setTimeout(callback, ms))
  const cancel = options.cancel ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>))
  let last: number | undefined
  let pending: unknown

  const loaded = () => {
    if (pending === undefined) return
    cancel(pending)
    pending = undefined
  }

  return {
    loaded,
    crash: (details) => {
      if (details.reason && IGNORED.has(details.reason)) return false
      const at = details.now ?? now()

      if (last !== undefined && at - last < windowMs) return false
      last = at
      loaded()
      options.reload()
      pending = schedule(() => {
        pending = undefined
        options.onStuck()
      }, stuckAfterMs)

      return true
    },
  }
}
