export type UsageResetFailure = "managed" | "command" | "verify" | "busy"

/**
 * What the corner control and its dialog can be showing. A press asks first (`confirming`), and only
 * a confirmed press takes `working`, so a second click cannot start a second reset and a misclick
 * never closes the app.
 */
export type UsageResetState =
  | { status: "idle" }
  | { status: "confirming" }
  | { status: "working" }
  | { status: "restarting" }
  | { status: "missing" }
  | { status: "failed"; reason: UsageResetFailure; detail?: string }

export type UsageResetEvent =
  | { type: "reset.requested" }
  | { type: "reset.cancelled" }
  | { type: "reset.confirmed" }
  | { type: "reset.missing" }
  | { type: "reset.failed"; reason: UsageResetFailure; detail?: string }
  | { type: "reset.started" }
  | { type: "reset.done" }
  | { type: "dialog.dismissed" }

export const IDLE_USAGE_RESET: UsageResetState = { status: "idle" }

export function transitionUsageReset(state: UsageResetState, event: UsageResetEvent): UsageResetState {
  switch (event.type) {
    case "reset.requested":
      return state.status === "idle" ? { status: "confirming" } : state

    case "reset.cancelled":
      return state.status === "confirming" ? IDLE_USAGE_RESET : state

    case "reset.confirmed":
      // `idle` covers a retry: the failure dialog closes before it asks for another run, and the
      // person already accepted the reset once.
      return state.status === "confirming" || state.status === "idle" ? { status: "working" } : state

    case "reset.missing":
      return state.status === "working" ? { status: "missing" } : state

    case "reset.failed":
      if (state.status !== "working") return state

      return event.detail
        ? { status: "failed", reason: event.reason, detail: event.detail }
        : { status: "failed", reason: event.reason }

    case "reset.started":
      // Main pushes this event for automatic resets too, where no click ever set `working`, and for a
      // manual reset whose confirmation dialog is still open.
      return state.status === "idle" || state.status === "confirming" || state.status === "working"
        ? { status: "restarting" }
        : state

    case "reset.done":
      return state.status === "working" ? { status: "restarting" } : state

    case "dialog.dismissed":
      return isUsageResetDialogOpen(state) || state.status === "confirming" ? IDLE_USAGE_RESET : state
  }
}

export function isUsageResetBusy(state: UsageResetState) {
  return state.status === "working" || state.status === "restarting"
}

export function isUsageResetConfirmOpen(state: UsageResetState) {
  return state.status === "confirming"
}

export function isUsageResetDialogOpen(
  state: UsageResetState,
): state is Extract<UsageResetState, { status: "missing" | "failed" }> {
  return state.status === "missing" || state.status === "failed"
}

export function usageResetLabelKey(state: UsageResetState) {
  if (state.status === "working") return "usageReset.working" as const

  if (state.status === "restarting") return "usageReset.restarting" as const

  return "usageReset.button" as const
}
