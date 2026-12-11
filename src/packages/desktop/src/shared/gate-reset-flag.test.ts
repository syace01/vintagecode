import { describe, expect, test } from "bun:test"
import { gateResetFlagged } from "./gate-reset-flag"

describe("gate reset flag", () => {
  test("finds the flag among other arguments", () => {
    expect(gateResetFlagged(["/app/vintagecode.exe", "--gate-reset"])).toBe(true)
    expect(gateResetFlagged(["--reset", "--gate-reset", "--enable-logging"])).toBe(true)
  })

  test("stays off without the flag", () => {
    expect(gateResetFlagged(["/app/vintagecode.exe"])).toBe(false)
    expect(gateResetFlagged([])).toBe(false)
  })

  test("is not confused by the reset flag or a value", () => {
    // The usage reset flag relaunches the app. It must not clear the licence as a side effect.
    expect(gateResetFlagged(["--reset"])).toBe(false)
    expect(gateResetFlagged(["--gate-reset=1"])).toBe(false)
    expect(gateResetFlagged(["--gate-reset-now"])).toBe(false)
  })
})
