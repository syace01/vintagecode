import { describe, expect, test } from "bun:test"
import { capLines, diagnosticsText, MAX_DIAGNOSTICS_LINES, redactRoute } from "./diagnostics"

describe("the diagnostics note", () => {
  test("names the build, the system and the route", () => {
    const text = diagnosticsText({
      version: "2.2.8",
      os: "windows",
      route: "http://127.0.0.1:40000",
    })

    expect(text.split("\n")[0]).toBe("version: 2.2.8")
    expect(text).toInclude("system: windows")
    expect(text).toInclude("route: http://127.0.0.1:40000")
  })

  test("says so when a fact is missing", () => {
    const text = diagnosticsText({})

    expect(text).toInclude("version: unknown")
    expect(text).toInclude("system: unknown")
    expect(text).toInclude("route: none saved")
    expect(text).toInclude("device: unknown")
    expect(text).toInclude("key: none")
  })

  test("names the device id and the key time left", () => {
    const text = diagnosticsText({
      deviceId: "abc123def456",
      key: { hours: 23, minutes: 41, expired: false },
    })

    expect(text).toInclude("device: abc123def456")
    expect(text).toInclude("key: 23 h 41 m left")
  })

  test("an ended key says so, not a countdown of zero", () => {
    expect(diagnosticsText({ key: { hours: 0, minutes: 0, expired: true } })).toInclude("key: ended")
  })

  test("a route with a user name and password loses both", () => {
    expect(redactRoute("http://user:secret@127.0.0.1:40000")).toBe("http://127.0.0.1:40000")
    expect(diagnosticsText({ route: "http://user:secret@127.0.0.1:40000" })).not.toInclude("secret")
    expect(diagnosticsText({ route: "http://user:secret@127.0.0.1:40000" })).not.toInclude("user")
  })

  test("a route that is not a URL is not printed", () => {
    expect(redactRoute("VC-ABCDE-ABCDE-ABCDE")).toBe("unreadable")
    expect(diagnosticsText({ route: "VC-ABCDE-ABCDE-ABCDE" })).not.toInclude("VC-")
  })

  test("a key or a token passed by mistake never lands in the note", () => {
    const facts = {
      version: "2.2.8",
      os: "windows",
      route: "http://127.0.0.1:40000",
      key: "VC-AAAAA-BBBBB-CCCCC",
      token: "8f14e45fceea167a5a36dedd4bea2543",
    }

    const text = diagnosticsText(facts as never)

    expect(text).not.toInclude("VC-AAAAA")
    expect(text).not.toInclude("8f14e45f")
  })

  test("the note is cut at a hundred lines", () => {
    const long = Array.from({ length: 150 }, (_, index) => `line ${index + 1}`).join("\n")
    const capped = capLines(long)

    expect(capped.split("\n").length).toBe(MAX_DIAGNOSTICS_LINES)
    expect(capped.split("\n")[0]).toBe("line 51")
    expect(capLines("one\ntwo")).toBe("one\ntwo")
  })
})
