import { describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { writable } from "./folder"

describe("the reset's data folder", () => {
  test("a real folder is writable", () => {
    const dir = mkdtempSync(join(tmpdir(), "vintagecode-folder-"))

    try {
      expect(writable(dir)).toBe(true)
      mkdirSync(join(dir, "nested"))
      expect(writable(join(dir, "nested"))).toBe(true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("a folder that is not there is not writable", () => {
    expect(writable(join(tmpdir(), "vintagecode-folder-that-is-not-there", "deeper"))).toBe(false)
  })

  test("a file is not a folder, so it is not writable", () => {
    const dir = mkdtempSync(join(tmpdir(), "vintagecode-folder-file-"))
    const file = join(dir, "usage-reset-report.json")

    try {
      writeFileSync(file, "{}", "utf8")
      expect(writable(file)).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
