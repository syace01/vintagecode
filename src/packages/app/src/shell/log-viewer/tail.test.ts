import { describe, expect, test } from "bun:test"
import { MAX_LOG_VIEW_LINES, tailLines } from "./tail"

describe("the log tail", () => {
  test("keeps a short log as it is", () => {
    expect(tailLines("one\ntwo")).toBe("one\ntwo")
  })

  test("drops the empty line a final newline leaves", () => {
    expect(tailLines("one\ntwo\n")).toBe("one\ntwo")
  })

  test("cuts a long log to its last 500 lines", () => {
    const log = Array.from({ length: 1200 }, (_, index) => `line ${index + 1}`).join("\n")
    const kept = tailLines(log).split("\n")

    expect(kept.length).toBe(MAX_LOG_VIEW_LINES)
    expect(kept[0]).toBe("line 701")
    expect(kept[kept.length - 1]).toBe("line 1200")
  })

  test("an empty log stays empty", () => {
    expect(tailLines("")).toBe("")
  })
})
