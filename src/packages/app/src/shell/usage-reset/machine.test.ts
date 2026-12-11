import { describe, expect, test } from "bun:test"
import {
  IDLE_USAGE_RESET,
  lastReset,
  resetShortcut,
  resetTimeText,
  saveLastReset,
  transitionUsageReset,
  type UsageResetEvent,
  type UsageResetState,
} from "./machine"

const replay = (events: UsageResetEvent[], state: UsageResetState = IDLE_USAGE_RESET) =>
  events.reduce((value, event) => transitionUsageReset(value, event), state)

describe("usage reset", () => {
  test("a press asks first, and only a confirmation starts the work", () => {
    const confirming = replay([{ type: "reset.requested" }])
    expect(confirming).toEqual({ status: "confirming" })

    const working = transitionUsageReset(confirming, { type: "reset.confirmed" })
    expect(working).toEqual({ status: "armed" })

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
    expect(transitionUsageReset(dismissed, { type: "reset.confirmed" })).toEqual({ status: "armed" })
  })

  test("the boot after a reset shows the report once and dismisses it", () => {
    const reported = transitionUsageReset(IDLE_USAGE_RESET, {
      type: "reset.reported",
      outcome: { ok: true, ip: "203.0.113.9", previous: "198.51.100.4", via: "warp", tries: 1 },
    })

    expect(reported).toEqual({
      status: "reported",
      outcome: { ok: true, ip: "203.0.113.9", previous: "198.51.100.4", via: "warp", tries: 1 },
    })

    const dismissed = transitionUsageReset(reported, { type: "dialog.dismissed" })
    expect(dismissed).toEqual(IDLE_USAGE_RESET)

    // A report that arrives late cannot pull a confirmation or a run out of its phase.
    const confirming = replay([{ type: "reset.requested" }])
    expect(
      transitionUsageReset(confirming, {
        type: "reset.reported",
        outcome: { ok: true },
      }),
    ).toBe(confirming)
    expect(
      transitionUsageReset(replay([{ type: "reset.requested" }, { type: "reset.confirmed" }]), {
        type: "reset.reported",
        outcome: { ok: false },
      }),
    ).toEqual({ status: "armed" })
  })

  test("an undo before the window closes leaves the app open", () => {
    const armed = replay([{ type: "reset.requested" }, { type: "reset.confirmed" }])
    expect(armed).toEqual({ status: "armed" })

    // Armed counts as busy, so a second press starts nothing while the undo link is up.
    expect(transitionUsageReset(armed, { type: "reset.requested" })).toBe(armed)

    const undone = transitionUsageReset(armed, { type: "reset.undone" })
    expect(undone).toEqual(IDLE_USAGE_RESET)
    expect(transitionUsageReset(undone, { type: "reset.undone" })).toBe(undone)
  })

  test("a reset that starts during the undo window wins over the undo", () => {
    const armed = replay([{ type: "reset.requested" }, { type: "reset.confirmed" }])
    const restarting = transitionUsageReset(armed, { type: "reset.started" })
    expect(restarting).toEqual({ status: "restarting" })

    // The undo link is gone by then: it cannot pull a running reset back to idle.
    expect(transitionUsageReset(restarting, { type: "reset.undone" })).toBe(restarting)

    const failed = transitionUsageReset(armed, { type: "reset.failed", reason: "busy" })
    expect(failed).toEqual({ status: "failed", reason: "busy" })
  })

  test("an automatic reset comes back quietly", () => {
    const silent = transitionUsageReset(IDLE_USAGE_RESET, {
      type: "reset.reported",
      outcome: { ok: true, ip: "203.0.113.9", via: "warp", automatic: true },
    })

    // The prompt's own notice already said the reset ran, so the boot does not stop the person.
    expect(silent).toEqual(IDLE_USAGE_RESET)

    const manual = transitionUsageReset(IDLE_USAGE_RESET, {
      type: "reset.reported",
      outcome: { ok: true, ip: "203.0.113.9", via: "warp", automatic: false },
    })
    expect(manual).toMatchObject({ status: "reported" })
  })

  test("a second reset after a finished one asks again", () => {
    const reported = transitionUsageReset(IDLE_USAGE_RESET, {
      type: "reset.reported",
      outcome: { ok: true, ip: "203.0.113.9", via: "warp" },
    })
    const dismissed = transitionUsageReset(reported, { type: "dialog.dismissed" })

    // The run left the machine idle, so the next press is a fresh confirmation, not a retry.
    const second = replay([{ type: "reset.requested" }], dismissed)
    expect(second).toEqual({ status: "confirming" })
    expect(transitionUsageReset(second, { type: "reset.confirmed" })).toEqual({ status: "armed" })
  })

  test("the reset shortcut is the bare chord, nothing more", () => {
    const key = { key: "r", ctrlKey: true, metaKey: false, altKey: true, shiftKey: false }
    expect(resetShortcut(key)).toBe(true)
    expect(resetShortcut({ ...key, key: "R" })).toBe(true)
    expect(resetShortcut({ ...key, ctrlKey: false, metaKey: true })).toBe(true)

    // A plain key, a missing modifier and an extra shift all decline, so typing a letter never resets.
    expect(resetShortcut({ ...key, ctrlKey: false, metaKey: false })).toBe(false)
    expect(resetShortcut({ ...key, altKey: false })).toBe(false)
    expect(resetShortcut({ ...key, shiftKey: true })).toBe(false)
    expect(resetShortcut({ ...key, key: "t" })).toBe(false)
  })

  test("the last reset time is the clock time today, with the day before that", () => {
    const today = new Date(2026, 11, 11, 9, 5).getTime()
    expect(resetTimeText(today, new Date(2026, 11, 11, 18, 0).getTime())).toBe("09:05")
    expect(resetTimeText(today, new Date(2026, 11, 12, 0, 30).getTime())).toBe("Dec 11, 09:05")
    expect(resetTimeText(Number.NaN)).toBe(undefined)
  })

  test("the last reset note survives a boot and refuses a broken value", () => {
    localStorage.removeItem("vintagecode.usage-reset.last")
    expect(lastReset()).toBe(undefined)

    saveLastReset(1_800_000_000_000)
    expect(lastReset()).toBe(1_800_000_000_000)

    localStorage.setItem("vintagecode.usage-reset.last", "nope")
    expect(lastReset()).toBe(undefined)

    localStorage.removeItem("vintagecode.usage-reset.last")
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
