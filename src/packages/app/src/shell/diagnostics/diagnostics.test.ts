import { describe, expect, test } from "bun:test"
import { diagnosticsText, redactRoute } from "./diagnostics"

describe("the diagnostics note", () => {
  test("names the build, the system and the route", () => {
    const text = diagnosticsText({
      version: "2.2.8",
      os: "windows",
      route: "http://127.0.0.1:40000",
    })

    expect(text).toBe("version: 2.2.8\nsystem: windows\nroute: http://127.0.0.1:40000")
  })

  test("says so when a fact is missing", () => {
    expect(diagnosticsText({})).toBe("version: unknown\nsystem: unknown\nroute: none saved")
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

    const text = diagnosticsText(facts)

    expect(text).not.toInclude("VC-AAAAA")
    expect(text).not.toInclude("8f14e45f")
  })
})
