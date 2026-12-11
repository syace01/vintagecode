export type UsageResetFailure = "managed" | "command" | "verify" | "busy" | "folder"

/** What the console left on disk for the boot after a reset. */
export type UsageResetOutcome = {
  ok: boolean
  ip?: string
  previous?: string
  via?: string
  durationMs?: number
  tries?: number
  automatic?: boolean
  interrupted?: string
}

/**
 * What the corner control and its dialog can be showing. A press asks first (`confirming`), and only
 * a confirmed press takes `working`, so a second click cannot start a second reset and a misclick
 * never closes the app. `reported` is the boot after a reset, holding what the console did while the
 * window was closed.
 */
export type UsageResetState =
  | { status: "idle" }
  | { status: "confirming" }
  | { status: "armed" }
  | { status: "working" }
  | { status: "restarting" }
  | { status: "missing" }
  | { status: "failed"; reason: UsageResetFailure; detail?: string }
  | { status: "reported"; outcome: UsageResetOutcome }

export type UsageResetEvent =
  | { type: "reset.requested" }
  | { type: "reset.cancelled" }
  | { type: "reset.confirmed" }
  | { type: "reset.undone" }
  | { type: "reset.missing" }
  | { type: "reset.failed"; reason: UsageResetFailure; detail?: string }
  | { type: "reset.started" }
  | { type: "reset.done" }
  | { type: "reset.reported"; outcome: UsageResetOutcome }
  | { type: "dialog.dismissed" }

export const IDLE_USAGE_RESET: UsageResetState = { status: "idle" }

/** The command the Help menu fires. It carries no keybind: the chord is the pill's own listener. */
export const USAGE_RESET_COMMAND = { id: "usage.reset" }

export function transitionUsageReset(state: UsageResetState, event: UsageResetEvent): UsageResetState {
  switch (event.type) {
    case "reset.requested":
      return state.status === "idle" ? { status: "confirming" } : state

    case "reset.cancelled":
      return state.status === "confirming" ? IDLE_USAGE_RESET : state

    case "reset.confirmed":
      // `idle` covers a retry: the failure dialog closes before it asks for another run, and the
      // person already accepted the reset once.
      return state.status === "confirming" || state.status === "idle" ? { status: "armed" } : state

    case "reset.undone":
      // The app has not closed yet, so an undo costs nothing: the window goes back to idle and the
      // reset never starts.
      return state.status === "armed" ? IDLE_USAGE_RESET : state

    case "reset.missing":
      return state.status === "working" || state.status === "armed" ? { status: "missing" } : state

    case "reset.failed":
      if (state.status !== "working" && state.status !== "armed") return state

      return event.detail
        ? { status: "failed", reason: event.reason, detail: event.detail }
        : { status: "failed", reason: event.reason }

    case "reset.started":
      // Main pushes this event for automatic resets too, where no click ever set `working`, and for a
      // manual reset whose confirmation dialog is still open.
      return state.status === "idle" ||
        state.status === "confirming" ||
        state.status === "armed" ||
        state.status === "working"
        ? { status: "restarting" }
        : state

    case "reset.done":
      return state.status === "working" || state.status === "armed" ? { status: "restarting" } : state

    case "reset.reported":
      // The report is consumed on the first boot after the reset. A run in flight owns the dialog,
      // so a stale report cannot interrupt it. An automatic reset already said what it did in the
      // prompt's own notice, so it stays silent: no dialog the person did not ask for.
      if (state.status !== "idle") return state

      return event.outcome.automatic ? state : { status: "reported", outcome: event.outcome }

    case "dialog.dismissed":
      return isUsageResetDialogOpen(state) || state.status === "confirming" ? IDLE_USAGE_RESET : state
  }
}

export function isUsageResetBusy(state: UsageResetState) {
  return state.status === "armed" || state.status === "working" || state.status === "restarting"
}

export function isUsageResetConfirmOpen(state: UsageResetState) {
  return state.status === "confirming"
}

export function isUsageResetDialogOpen(
  state: UsageResetState,
): state is Extract<UsageResetState, { status: "missing" | "failed" | "reported" }> {
  return state.status === "missing" || state.status === "failed" || state.status === "reported"
}

export function usageResetLabelKey(state: UsageResetState) {
  if (state.status === "armed") return "usageReset.armed" as const

  if (state.status === "working") return "usageReset.working" as const

  if (state.status === "restarting") return "usageReset.restarting" as const

  return "usageReset.button" as const
}

// The time of the last reset is a local note. The report on disk is consumed by the boot that reads
// it, so a later boot would have nothing to show without this key.
const LAST_RESET_KEY = "vintagecode.usage-reset.last"

export function saveLastReset(at: number) {
  try {
    localStorage.setItem(LAST_RESET_KEY, String(at))
  } catch {}
}

export function lastReset() {
  try {
    const raw = localStorage.getItem(LAST_RESET_KEY)

    if (!raw) return undefined

    const at = Number(raw)

    return Number.isFinite(at) && at > 0 ? at : undefined
  } catch {
    return undefined
  }
}

/** Ctrl+Alt+R, or Command+Alt+R on a Mac. The key only opens the confirmation, never a reset. */
export function resetShortcut(event: {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
}) {
  return (event.ctrlKey || event.metaKey) && event.altKey && !event.shiftKey && event.key.toLowerCase() === "r"
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** The local clock time of the last reset, with the day only when it was not today. */
export function resetTimeText(at: number, now = Date.now()) {
  const date = new Date(at)

  if (Number.isNaN(date.getTime())) return undefined

  const time = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`

  if (new Date(now).toDateString() === date.toDateString()) return time

  return `${MONTHS[date.getMonth()]} ${date.getDate()}, ${time}`
}
