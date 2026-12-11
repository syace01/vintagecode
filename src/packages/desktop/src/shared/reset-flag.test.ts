import { describe, expect, test } from "bun:test"
import { resetFlagged, withoutResetFlag } from "./reset-flag"

describe("the --reset start flag", () => {
  test("is found in a real command line", () => {
    expect(resetFlagged(["VintageCode.exe", "--reset", "--no-sandbox"])).toBe(true)
    expect(resetFlagged(["--reset"])).toBe(true)
  })

  test("a plain start is not a reset", () => {
    expect(resetFlagged(["VintageCode.exe"])).toBe(false)
    expect(resetFlagged([])).toBe(false)
  })

  test("a longer word that starts the same is not the flag", () => {
    expect(resetFlagged(["--reset-all"])).toBe(false)
  })

  test("the flag is taken out, and the rest of the line is kept in order", () => {
    expect(withoutResetFlag(["app.exe", "--reset", "--no-sandbox"])).toEqual(["app.exe", "--no-sandbox"])
    expect(withoutResetFlag(["app.exe"])).toEqual(["app.exe"])
  })
})
