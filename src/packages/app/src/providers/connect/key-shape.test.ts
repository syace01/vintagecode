import { describe, expect, test } from "bun:test"
import { keyBlocking, keyProblem, SHORT_KEY } from "./key-shape"

describe("the API key shape", () => {
  test("an empty box is empty", () => {
    expect(keyProblem("")).toBe("empty")
    expect(keyProblem("   \n ")).toBe("empty")
    expect(keyBlocking(keyProblem(""))).toBe(true)
  })

  test("a space or a newline inside the paste is caught", () => {
    expect(keyProblem("sk-abc def")).toBe("whitespace")
    expect(keyProblem("sk-abc\ndef")).toBe("whitespace")
    expect(keyBlocking(keyProblem("sk-abc def"))).toBe(true)
  })

  test("a short key warns but does not block", () => {
    expect(keyProblem("sk-123")).toBe("short")
    expect(keyBlocking(keyProblem("sk-123"))).toBe(false)
  })

  test("a full key has no problem", () => {
    expect(keyProblem("sk-proj-abcdefghijklmnop1234567890")).toBeUndefined()
    expect(keyProblem("a".repeat(SHORT_KEY))).toBeUndefined()
  })

  test("a trailing newline from a copy is not a space inside the key", () => {
    expect(keyProblem("sk-proj-abcdefghijklmnop1234567890\n")).toBeUndefined()
  })
})
