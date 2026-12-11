import { describe, expect, test } from "bun:test"
import { keyLabel } from "./label"

describe("the key line", () => {
  test("shows the hours and the minutes left", () => {
    expect(keyLabel({ hours: 23, minutes: 41, expired: false })).toBe("key 23 h 41 m")
    expect(keyLabel({ hours: 0, minutes: 5, expired: false })).toBe("key 0 h 05 m")
  })

  test("says the key ended, not a countdown of zero", () => {
    expect(keyLabel({ hours: 0, minutes: 0, expired: true })).toBe("key ended")
  })

  test("says there is no key when none was stored", () => {
    expect(keyLabel(undefined)).toBe("no key")
  })
})
