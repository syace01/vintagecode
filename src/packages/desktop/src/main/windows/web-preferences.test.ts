import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { secureWebPreferences } from "./web-preferences"

describe("app window settings", () => {
  test("the page runs in a sandbox", () => {
    expect(secureWebPreferences("/tmp/preload.js").sandbox).toBe(true)
  })

  test("the page cannot require Node", () => {
    expect(secureWebPreferences("/tmp/preload.js").nodeIntegration).toBe(false)
  })

  test("the preload is kept apart from the page", () => {
    expect(secureWebPreferences("/tmp/preload.js").contextIsolation).toBe(true)
  })

  test("the preload path is passed through unchanged", () => {
    expect(secureWebPreferences("/tmp/preload.js").preload).toBe("/tmp/preload.js")
  })

  test("nothing can turn one of the three off", () => {
    // The function takes only a preload path, so a caller has no way to ask for a weaker window.
    expect(secureWebPreferences.length).toBe(1)
    expect(Object.keys(secureWebPreferences("/tmp/preload.js")).sort()).toEqual([
      "contextIsolation",
      "nodeIntegration",
      "preload",
      "sandbox",
    ])
  })

  test("every window this app makes uses it", () => {
    // Both creators run it rather than writing the three settings again: a copy is a place for one to drift.
    for (const file of ["appearance.ts", "early.ts"]) {
      const text = readFileSync(join(import.meta.dir, file), "utf8")

      expect(text).toContain("secureWebPreferences(")
      expect(text).not.toMatch(/nodeIntegration:\s*true/)
      expect(text).not.toMatch(/sandbox:\s*false/)
      expect(text).not.toMatch(/contextIsolation:\s*false/)
    }
  })
})
