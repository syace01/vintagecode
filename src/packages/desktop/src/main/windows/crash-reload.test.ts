import { describe, expect, test } from "bun:test"
import { CRASH_RELOAD_WINDOW_MS, createCrashReload } from "./crash-reload"

function setup(now = 0) {
  const reloads: number[] = []
  let clock = now

  return {
    reloads,
    crash: createCrashReload({
      reload: () => reloads.push(clock),
      now: () => clock,
    }),
    at(time: number) {
      clock = time
    },
  }
}

describe("the quiet reload after a crash", () => {
  test("the first crash reloads once", () => {
    const app = setup()

    expect(app.crash({ reason: "crashed" })).toBe(true)
    expect(app.reloads).toEqual([0])
  })

  test("a crash straight after the reload opens the dialog instead of reloading again", () => {
    const app = setup()

    app.crash({ reason: "crashed" })
    expect(app.crash({ reason: "crashed" })).toBe(false)
    expect(app.crash({ reason: "oom" })).toBe(false)
    expect(app.reloads).toHaveLength(1)
  })

  test("a crash a minute later is a new incident and reloads again", () => {
    const app = setup()

    app.crash({ reason: "crashed" })
    app.at(CRASH_RELOAD_WINDOW_MS)
    expect(app.crash({ reason: "crashed" })).toBe(true)
    expect(app.reloads).toHaveLength(2)
  })

  test("a clean exit or a killed process is not a crash to reload", () => {
    const app = setup()

    expect(app.crash({ reason: "clean-exit" })).toBe(false)
    expect(app.crash({ reason: "killed" })).toBe(false)
    expect(app.reloads).toEqual([])
  })

  test("the window is measured from the last reload, not from the first crash", () => {
    const app = setup()

    app.crash({ reason: "crashed" })
    app.at(CRASH_RELOAD_WINDOW_MS - 1)
    expect(app.crash({ reason: "crashed" })).toBe(false)
    app.at(CRASH_RELOAD_WINDOW_MS * 2)
    expect(app.crash({ reason: "crashed" })).toBe(true)
    expect(app.reloads).toHaveLength(2)
  })
})
