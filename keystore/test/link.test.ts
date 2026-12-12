import { describe, expect, test } from "bun:test"
import { foreignLink } from "../src/workink"

describe("a gate from another link", () => {
  test("a token from the configured link is welcome", () => {
    expect(foreignLink("12345", "12345")).toBe(false)
    expect(foreignLink(12345, "12345")).toBe(false)
  })

  test("a token from a different link is refused", () => {
    expect(foreignLink("99999", "12345")).toBe(true)
    expect(foreignLink(99999, "12345")).toBe(true)
  })

  test("with no link id set nothing is refused, because any link may be used", () => {
    expect(foreignLink("99999", undefined)).toBe(false)
    expect(foreignLink("99999", "")).toBe(false)
  })

  test("a token Work.ink could not identify is not refused: the public check answers no link", () => {
    // `isValid` returns a bare boolean, so `linkId` is missing on a good token. Refusing it would close the gate.
    expect(foreignLink(undefined, "12345")).toBe(false)
    expect(foreignLink(null, "12345")).toBe(false)
  })
})
