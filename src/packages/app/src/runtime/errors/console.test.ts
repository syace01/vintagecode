import { describe, expect, test } from "bun:test"
import { formatConsoleArg, formatConsoleArgs, installConsoleFormat } from "./console"

describe("a console argument as log text", () => {
  test("an object is shown, not printed as [object Object]", () => {
    const line = formatConsoleArg({ reason: "timeout", attempt: 2 })

    expect(line).toBe('{"reason":"timeout","attempt":2}')
    expect(line).not.toInclude("[object Object]")
  })

  test("an error keeps its name and message", () => {
    expect(formatConsoleArg(new TypeError("bad input"))).toBe("TypeError: bad input")
  })

  test("a newline inside a string is collapsed, so one event is one line", () => {
    expect(formatConsoleArg("first\nsecond\r\nthird")).toBe("first second third")
  })

  test("plain values read as themselves", () => {
    expect(formatConsoleArg("text")).toBe("text")
    expect(formatConsoleArg(7)).toBe("7")
    expect(formatConsoleArg(undefined)).toBe("undefined")
    expect(formatConsoleArg(null)).toBe("null")
  })

  test("an object JSON cannot hold is still written", () => {
    expect(formatConsoleArg({ big: 10n, fn: () => 1, error: new Error("inner") })).toBe(
      '{"big":"10","fn":"[function]","error":"Error: inner"}',
    )
  })

  test("several arguments become one line", () => {
    expect(formatConsoleArgs(["event stream", { id: 1 }])).toBe('event stream {"id":1}')
  })
})

describe("installing it", () => {
  test("each call reaches the log once, as one line", () => {
    const lines: string[] = []
    const fake = {
      log: (...args: unknown[]) => lines.push(args.join("|")),
      warn: (...args: unknown[]) => lines.push(args.join("|")),
      error: (...args: unknown[]) => lines.push(args.join("|")),
      info: (...args: unknown[]) => lines.push(args.join("|")),
      debug: (...args: unknown[]) => lines.push(args.join("|")),
    }

    const restore = installConsoleFormat(fake)
    fake.error("failed", { code: 7 })
    fake.log("a\nb")

    expect(lines).toEqual(['failed {"code":7}', "a b"])
    restore()
  })

  test("the original methods come back", () => {
    const lines: string[] = []
    const original = (...args: unknown[]) => lines.push(args.join("|"))
    const fake = { log: original, warn: original, error: original, info: original, debug: original }

    const restore = installConsoleFormat(fake)
    restore()
    fake.log("plain", "two")

    expect(lines).toEqual(["plain|two"])
  })
})
