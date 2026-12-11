import { describe, expect, test } from "bun:test"
import { WHAT_THIS_DOES } from "./text"

describe("the what-this-does text", () => {
  test("reads in about a minute", () => {
    const words = WHAT_THIS_DOES.lines.join(" ").split(/\s+/).length

    expect(words).toBeLessThan(150)
    expect(words).toBeGreaterThan(40)
  })

  test("keeps each line short enough to read at a glance", () => {
    for (const line of WHAT_THIS_DOES.lines) {
      expect(line.length).toBeLessThan(160)
      expect(line.trim()).toBe(line)
      expect(line.endsWith(".")).toBe(true)
    }
  })

  test("names the four places a person should know about", () => {
    const text = WHAT_THIS_DOES.lines.join(" ")

    expect(text).toInclude("project folder")
    expect(text).toInclude("provider")
    expect(text).toInclude("key server")
    expect(text).toInclude("this machine")
  })
})
