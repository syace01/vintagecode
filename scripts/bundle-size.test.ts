import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { compare, GROWTH_LIMIT, measure, shipped, type Sizes } from "./bundle-size"

const ROOT = join(import.meta.dir, "..")

function sizes(js: number, css = 0, files: Record<string, number> = {}): Sizes {
  return { js, css, map: 0, other: 0, files: { "app.js": js, ...files } }
}

describe("the bundle size report", () => {
  test("what a person waits for is the script and the style, not the map", () => {
    expect(shipped({ js: 100, css: 20, map: 5000, other: 7, files: {} })).toBe(120)
  })

  test("growth under the limit passes", () => {
    expect(compare(sizes(109), sizes(100)).over).toBe(false)
  })

  test("ten percent is the line, and it fails on it", () => {
    expect(compare(sizes(110), sizes(100)).over).toBe(true)
    expect(GROWTH_LIMIT).toBe(0.1)
  })

  test("a file that grew by ten percent is named with both numbers", () => {
    const now = sizes(100, 0, { "app.js": 100 })
    const before = sizes(100, 0, { "app.js": 90 })
    const result = compare(now, before)

    expect(result.grew).toEqual([{ name: "app.js", bytes: 100, before: 90 }])
  })

  test("a new file does not count as growth: it has no earlier size", () => {
    const now = sizes(200, 0, { "new.js": 100 })
    const before = sizes(200, 0, {})

    expect(compare(now, before).grew).toEqual([])
  })

  test("a baseline of zero does not divide by zero", () => {
    expect(compare(sizes(100), sizes(0)).growth).toBe(0)
  })

  test("a folder that is not there answers undefined, not a crash", () => {
    expect(measure(join(ROOT, "no-such-folder"))).toBeUndefined()
  })

  test("the baseline in the repository parses and holds real numbers", () => {
    const path = join(ROOT, "bundle-size.json")

    expect(existsSync(path)).toBe(true)
    const baseline = JSON.parse(readFileSync(path, "utf8")) as Sizes

    expect(baseline.js).toBeGreaterThan(1024)
    expect(Object.keys(baseline.files).length).toBeGreaterThan(100)
  })
})
