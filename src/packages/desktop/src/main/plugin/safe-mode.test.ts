import { describe, expect, test } from "bun:test"
import { SAFE_MODE_ENV, SAFE_MODE_FLAG, safeMode } from "./safe-mode"

describe("safe mode", () => {
  test("starts off", () => {
    expect(safeMode(["VintageCode.exe"], {})).toBe(false)
    expect(safeMode([], {})).toBe(false)
  })

  test("the flag turns it on", () => {
    expect(safeMode(["VintageCode.exe", SAFE_MODE_FLAG], {})).toBe(true)
    expect(safeMode([SAFE_MODE_FLAG], {})).toBe(true)
  })

  test("the environment variable turns it on, in the forms a person writes", () => {
    for (const value of ["1", "true", "TRUE", " yes "]) {
      expect(safeMode([], { [SAFE_MODE_ENV]: value })).toBe(true)
    }
  })

  test("any other value leaves it off", () => {
    for (const value of ["", "0", "false", "no", "maybe"]) {
      expect(safeMode([], { [SAFE_MODE_ENV]: value })).toBe(false)
    }
  })

  test("a flag that only looks like it does not count", () => {
    expect(safeMode(["--safe-mode-off"], {})).toBe(false)
    expect(safeMode(["--safe"], {})).toBe(false)
  })
})
