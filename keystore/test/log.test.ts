import { describe, expect, test } from "bun:test"
import { redactToken } from "../src/log"

describe("redact token", () => {
  test("keeps the first six characters and no more", () => {
    const token = "wwtok-1234567890abcdef"
    const shown = redactToken(token)

    expect(shown).toBe("wwtok-…")
    expect(shown).not.toContain("1234567890")
    expect(token.startsWith(shown.slice(0, 6))).toBe(true)
  })

  test("hides a value too short to give six away", () => {
    // Six of eight characters is most of the secret, so nothing is shown.
    expect(redactToken("abcdefgh")).toBe("…")
    expect(redactToken("abcdefghijkl")).toBe("…")
    expect(redactToken("")).toBe("…")
  })

  test("thirteen characters is the first length that shows a prefix", () => {
    expect(redactToken("abcdefghijklm")).toBe("abcdef…")
  })

  test("a padded value is trimmed before it is cut", () => {
    expect(redactToken("  abcdefghijklmnop  ")).toBe("abcdef…")
  })
})
