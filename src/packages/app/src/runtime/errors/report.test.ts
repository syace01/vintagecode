import { describe, expect, test } from "bun:test"
import { describeError, describeRejection, installErrorLog, type ErrorTarget } from "./report"

function fakeTarget(): ErrorTarget & { fire: (type: string, event: unknown) => void; listeners: number } {
  const map = new Map<string, Array<(event: unknown) => void>>()
  const state = { listeners: 0 }

  return {
    get listeners() {
      return state.listeners
    },
    addEventListener(type, listener) {
      map.set(type, [...(map.get(type) ?? []), listener])
      state.listeners++
    },
    removeEventListener(type, listener) {
      map.set(type, (map.get(type) ?? []).filter((item) => item !== listener))
      state.listeners--
    },
    fire(type, event) {
      for (const listener of map.get(type) ?? []) listener(event)
    },
  }
}

describe("a line for the log", () => {
  test("names the error and its first frames", () => {
    const line = describeRejection(new TypeError("cannot read x"))

    expect(line).toStartWith("TypeError: cannot read x")
    expect(line).toInclude(" at ")
  })

  test("a key inside the message is redacted before it is written", () => {
    const line = describeRejection(new Error("bad key sk-proj-abcdefghijklmnop1234"))

    expect(line).not.toInclude("abcdefghijklmnop1234")
    expect(line).toInclude("sk-***")
  })

  test("a reason that is not an error still gets a line", () => {
    expect(describeRejection("just a string")).toBe("just a string")
    expect(describeRejection(undefined)).toBe("unknown reason")
    expect(describeRejection({ code: 7 })).toBe("unknown reason")
  })

  test("a very long message is cut", () => {
    const line = describeRejection(new Error("x".repeat(5_000)))

    expect(line.length).toBe(2_001)
    expect(line.endsWith("…")).toBe(true)
  })

  test("an error event with only a message uses the message", () => {
    expect(describeError(undefined, "script failed")).toBe("script failed")
  })
})

describe("the window listeners", () => {
  test("a rejection and an error each write one line", () => {
    const target = fakeTarget()
    const lines: string[] = []
    installErrorLog(target, (line) => lines.push(line))

    target.fire("unhandledrejection", { reason: new Error("lost") })
    target.fire("error", { error: new Error("boom") })

    expect(lines).toHaveLength(2)
    expect(lines[0]).toInclude("lost")
    expect(lines[1]).toInclude("boom")
  })

  test("a failed image load writes nothing", () => {
    const target = fakeTarget()
    const lines: string[] = []
    installErrorLog(target, (line) => lines.push(line))

    target.fire("error", {})

    expect(lines).toEqual([])
  })

  test("removing the listeners stops the log", () => {
    const target = fakeTarget()
    const lines: string[] = []
    const remove = installErrorLog(target, (line) => lines.push(line))

    expect(target.listeners).toBe(2)
    remove()
    expect(target.listeners).toBe(0)

    target.fire("unhandledrejection", { reason: new Error("after") })
    expect(lines).toEqual([])
  })
})
