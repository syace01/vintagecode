import { describe, expect, test } from "bun:test"
import { IDLE_USAGE_RESET, transitionUsageReset, type UsageResetEvent, type UsageResetState } from "./machine"

const replay = (events: UsageResetEvent[], state: UsageResetState = IDLE_USAGE_RESET) =>
  events.reduce((value, event) => transitionUsageReset(value, event), state)

describe("usage reset", () => {
  test("a press asks first, and only a confirmation starts the work", () => {
    const confirming = replay([{ type: "reset.requested" }])
    expect(confirming).toEqual({ status: "confirming" })

    const working = transitionUsageReset(confirming, { type: "reset.confirmed" })
    expect(working).toEqual({ status: "working" })

    const started = transitionUsageReset(working, { type: "reset.started" })
    expect(started).toEqual({ status: "restarting" })

    // A late failure cannot pull a reset that already succeeded back out of its restart.
    expect(transitionUsageReset(started, { type: "reset.failed", reason: "verify" })).toBe(started)
  })

  test("a cancelled confirmation leaves the app open", () => {
    const confirming = replay([{ type: "reset.requested" }])
    const cancelled = transitionUsageReset(confirming, { type: "reset.cancelled" })
    expect(cancelled).toEqual(IDLE_USAGE_RESET)
    expect(transitionUsageReset(cancelled, { type: "reset.cancelled" })).toBe(cancelled)
  })

  test("the in-place path also lands on the same restart state", () => {
    const done = replay([
      { type: "reset.requested" },
      { type: "reset.confirmed" },
      { type: "reset.done" },
    ])
    expect(done).toEqual({ status: "restarting" })
  })

  test("a second press while a reset runs starts nothing new", () => {
    const working = replay([{ type: "reset.requested" }, { type: "reset.confirmed" }])
    expect(transitionUsageReset(working, { type: "reset.requested" })).toBe(working)

    const restarting = replay([{ type: "reset.started" }], working)
    expect(transitionUsageReset(restarting, { type: "reset.requested" })).toBe(restarting)
  })

  test("a dialog dismissal closes a confirmation too", () => {
    const confirming = replay([{ type: "reset.requested" }])
    expect(transitionUsageReset(confirming, { type: "dialog.dismissed" })).toEqual(IDLE_USAGE_RESET)
  })

  test("dismissing the failure dialog returns to idle and a result cannot reopen it", () => {
    const working = replay([{ type: "reset.requested" }, { type: "reset.confirmed" }])
    const missing = transitionUsageReset(working, { type: "reset.missing" })
    expect(missing).toEqual({ status: "missing" })

    const dismissed = transitionUsageReset(missing, { type: "dialog.dismissed" })
    expect(dismissed).toEqual(IDLE_USAGE_RESET)
    expect(transitionUsageReset(dismissed, { type: "reset.missing" })).toBe(dismissed)
  })

  test("a retry after the dialog closes runs without asking again", () => {
    const working = replay([{ type: "reset.requested" }, { type: "reset.confirmed" }])
    const failed = transitionUsageReset(working, { type: "reset.failed", reason: "busy" })
    expect(failed).toEqual({ status: "failed", reason: "busy" })

    const dismissed = transitionUsageReset(failed, { type: "dialog.dismissed" })
    expect(transitionUsageReset(dismissed, { type: "reset.confirmed" })).toEqual({ status: "working" })
  })

  test("a failure keeps the tool output only when there is some", () => {
    const working = replay([{ type: "reset.requested" }, { type: "reset.confirmed" }])
    expect(transitionUsageReset(working, { type: "reset.failed", reason: "command", detail: "error: no daemon" })).toEqual({
      status: "failed",
      reason: "command",
      detail: "error: no daemon",
    })
    expect(transitionUsageReset(working, { type: "reset.failed", reason: "verify" })).toEqual({
      status: "failed",
      reason: "verify",
    })
  })
})
