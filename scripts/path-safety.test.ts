import { describe, expect, test } from "bun:test"
import { spawnSync } from "node:child_process"
import { join } from "node:path"
import { NASTY } from "./check-path-safety"

describe("a folder name from a real Windows home", () => {
  test("it has a space and an accent", () => {
    expect(NASTY).toContain(" ")
    expect(NASTY).toMatch(/[^\x00-\x7f]/)
  })

  test("a child process reads and writes a path through it", () => {
    const run = spawnSync(process.execPath, [join(import.meta.dir, "check-path-safety.ts")], { encoding: "utf8" })

    expect(run.stdout).toContain("ok  a child process")
    expect(run.status).toBe(0)
  })
})
