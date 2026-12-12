import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { verdict, GB } from "./check-disk"
import { present, TARGETS } from "./clean"

const ROOT = join(import.meta.dir, "..")
const config = readFileSync(join(ROOT, "src/packages/desktop/electron.vite.config.ts"), "utf8")

describe("the disk check", () => {
  test("five gigabytes is the line, and it is a default, not a constant cast in stone", () => {
    expect(verdict(5 * GB).ok).toBe(true)
    expect(verdict(5 * GB - 1).ok).toBe(false)
    expect(verdict(2 * GB, 1).ok).toBe(true)
  })

  test("the message says both numbers, so a failed build explains itself", () => {
    expect(verdict(4.04 * GB).message).toBe("4.0 GB free, 5 GB needed")
  })
})

describe("the clean script", () => {
  test("nothing that has to be kept is in the list", () => {
    // A clean script that removes a source file, a lockfile or a local secret costs a working day.
    for (const target of TARGETS) {
      expect({ target, dangerous: /node_modules|bun\.lock|package\.json|\.dev\.vars|\/src\/renderer/.test(target) }).toEqual({
        target,
        dangerous: false,
      })
    }
  })

  test("asking what is there does not remove anything", () => {
    const before = present()

    expect(Array.isArray(before)).toBe(true)
    expect(present()).toEqual(before)
  })
})

describe("a release build", () => {
  test("ships no source map, and a local build can ask for one", () => {
    // The map is the whole source in one file; a release must not carry it, and a stack trace sometimes needs it.
    expect(config).toContain('process.env.VINTAGECODE_SOURCEMAP === "1"')
    expect(config).toContain('command === "build" ? process.env.VINTAGECODE_SOURCEMAP === "1" : true')
  })
})
