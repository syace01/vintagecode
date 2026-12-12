import { describe, expect, test } from "bun:test"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { averageLineLength, files } from "./check-renderer"

const ROOT = join(import.meta.dir, "..")
const RENDERER = join(ROOT, "src", "packages", "desktop", "out", "renderer")

describe("the renderer check", () => {
  test("the average line length of a minified file is large", () => {
    expect(averageLineLength("var a=1;var b=2;")).toBeGreaterThan(10)
  })

  test("an empty file answers zero, not a division by zero", () => {
    expect(averageLineLength("")).toBe(0)
    expect(averageLineLength("\n\n  \n")).toBe(0)
  })

  test("files walks into folders and returns full paths", () => {
    const found = files(join(ROOT, "scripts"))

    expect(found.length).toBeGreaterThan(5)
    expect(found).toContain(join(ROOT, "scripts", "check-renderer.ts"))
    expect(found.some((path) => path.includes(`${join("scripts", "release")}`))).toBe(true)
  })

  test("a built renderer, if there is one, holds no node_modules folder", () => {
    // A fresh runner has no build, and the name says "if there is one": nothing to inspect is not a
    // failure. Reading the folder anyway threw ENOENT and failed the checks workflow on every push.
    if (!existsSync(RENDERER)) return

    // The check itself is the proof for the build in `out`; this asserts the rule on whatever is there.
    expect(files(RENDERER).filter((path) => path.includes("node_modules")).length).toBe(0)
  })
})
