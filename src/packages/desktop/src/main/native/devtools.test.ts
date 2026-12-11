import { describe, expect, test } from "bun:test"
import { devToolsAllowed } from "./devtools"

describe("developer tools", () => {
  test("a released build keeps them shut", () => {
    expect(devToolsAllowed(true, undefined)).toBe(false)
  })

  test("a development build opens them", () => {
    expect(devToolsAllowed(false, undefined)).toBe(true)
  })

  test("an empty override changes nothing", () => {
    expect(devToolsAllowed(true, "")).toBe(false)
  })

  test("the override opens them for one support call", () => {
    expect(devToolsAllowed(true, "1")).toBe(true)
    expect(devToolsAllowed(true, "true")).toBe(true)
  })

  test("any other value is not the override", () => {
    expect(devToolsAllowed(true, "yes")).toBe(false)
    expect(devToolsAllowed(false, "0")).toBe(true)
  })
})
