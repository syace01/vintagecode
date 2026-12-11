import { describe, expect, test } from "bun:test"
import { CRASH_RELOAD_STUCK_MS, CRASH_RELOAD_WINDOW_MS, createCrashReload } from "./crash-reload"

function setup(now = 0) {
  const reloads: number[] = []
  const stuck: number[] = []
  const timers: Array<{ run: () => void; cancelled: boolean; ms: number }> = []
  let clock = now

  return {
    reloads,
    stuck,
    timers,
    crash: createCrashReload({
      reload: () => reloads.push(clock),
      onStuck: () => stuck.push(clock),
      now: () => clock,
      schedule: (callback, ms) => {
        const timer = { run: callback, cancelled: false, ms }
        timers.push(timer)
        return timer
      },
      cancel: (handle) => {
        const timer = handle as { cancelled: boolean }
        timer.cancelled = true
      },
    }),
    at(time: number) {
      clock = time
    },
    /** Fires the timer the reload scheduled, unless the page reported back first. */
    runTimers() {
      for (const timer of timers) if (!timer.cancelled) timer.run()
    },
  }
}

describe("the quiet reload after a crash", () => {
  test("the first crash reloads once", () => {
    const app = setup()

    expect(app.crash.crash({ reason: "crashed" })).toBe(true)
    expect(app.reloads).toEqual([0])
  })

  test("a crash straight after the reload opens the dialog instead of reloading again", () => {
    const app = setup()

    app.crash.crash({ reason: "crashed" })
    expect(app.crash.crash({ reason: "crashed" })).toBe(false)
    expect(app.crash.crash({ reason: "oom" })).toBe(false)
    expect(app.reloads).toHaveLength(1)
  })

  test("a crash a minute later is a new incident and reloads again", () => {
    const app = setup()

    app.crash.crash({ reason: "crashed" })
    app.at(CRASH_RELOAD_WINDOW_MS)
    expect(app.crash.crash({ reason: "crashed" })).toBe(true)
    expect(app.reloads).toHaveLength(2)
  })

  test("a clean exit or a killed process is not a crash to reload", () => {
    const app = setup()

    expect(app.crash.crash({ reason: "clean-exit" })).toBe(false)
    expect(app.crash.crash({ reason: "killed" })).toBe(false)
    expect(app.reloads).toEqual([])
    expect(app.timers).toEqual([])
  })

  test("the window is measured from the last reload, not from the first crash", () => {
    const app = setup()

    app.crash.crash({ reason: "crashed" })
    app.at(CRASH_RELOAD_WINDOW_MS - 1)
    expect(app.crash.crash({ reason: "crashed" })).toBe(false)
    app.at(CRASH_RELOAD_WINDOW_MS * 2)
    expect(app.crash.crash({ reason: "crashed" })).toBe(true)
    expect(app.reloads).toHaveLength(2)
  })
})

describe("a quiet reload that never comes back", () => {
  test("the wait starts with the reload and is the stuck time", () => {
    const app = setup()

    app.crash.crash({ reason: "crashed" })

    expect(app.timers).toHaveLength(1)
    expect(app.timers[0]?.ms).toBe(CRASH_RELOAD_STUCK_MS)
  })

  test("a page that finishes loading cancels the wait", () => {
    const app = setup()

    app.crash.crash({ reason: "crashed" })
    app.crash.loaded()
    app.runTimers()

    expect(app.stuck).toEqual([])
  })

  test("a page that never loads asks for the dialog", () => {
    const app = setup()

    app.crash.crash({ reason: "crashed" })
    app.runTimers()

    expect(app.stuck).toEqual([0])
  })

  test("loading without a reload does nothing", () => {
    const app = setup()

    app.crash.loaded()
    app.runTimers()

    expect(app.stuck).toEqual([])
  })
})
