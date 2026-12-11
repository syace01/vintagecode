import { describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { bumpResetCount, readResetCount } from "./count"

const withDir = (run: (dir: string) => void) => {
  const dir = mkdtempSync(join(tmpdir(), "vintagecode-count-"))

  try {
    run(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

describe("the reset count on this machine", () => {
  test("a machine with no count starts at one and goes up by one", () => {
    withDir((dir) => {
      expect(readResetCount(dir)).toBe(0)
      expect(bumpResetCount(dir)).toBe(1)
      expect(bumpResetCount(dir)).toBe(2)
      expect(readResetCount(dir)).toBe(2)
    })
  })

  test("a broken file reads as zero, so the next run is one, not nothing", () => {
    withDir((dir) => {
      writeFileSync(join(dir, "usage-reset-count.json"), "not json", "utf8")
      expect(readResetCount(dir)).toBe(0)
      expect(bumpResetCount(dir)).toBe(1)
    })
  })

  test("a negative or text count is refused", () => {
    withDir((dir) => {
      writeFileSync(join(dir, "usage-reset-count.json"), JSON.stringify({ count: -4 }), "utf8")
      expect(readResetCount(dir)).toBe(0)

      writeFileSync(join(dir, "usage-reset-count.json"), JSON.stringify({ count: "9" }), "utf8")
      expect(readResetCount(dir)).toBe(0)
    })
  })
})
