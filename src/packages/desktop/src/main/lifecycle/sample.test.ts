import { describe, expect, test } from "bun:test"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { SAMPLE_FILES, sampleDirectory, writeSample } from "./sample"

function folder() {
  return mkdtempSync(join(tmpdir(), "vintagecode-sample-"))
}

describe("the sample project", () => {
  test("has two files and one script", () => {
    expect(SAMPLE_FILES).toHaveLength(3)
    expect(SAMPLE_FILES).toContain("hello.js")
    expect(SAMPLE_FILES).toContain("README.md")
    expect(SAMPLE_FILES).toContain("package.json")
  })

  test("lives under the app's own data folder, not Documents", () => {
    expect(sampleDirectory("C:/Users/sam/AppData/Roaming/VintageCode", "VintageCode sample")).toBe(
      join("C:/Users/sam/AppData/Roaming/VintageCode", "projects", "VintageCode sample"),
    )
  })

  test("writes the files into an empty folder", () => {
    const dir = folder()

    try {
      expect(writeSample(dir).sort()).toEqual([...SAMPLE_FILES].sort())

      const script = readFileSync(join(dir, "hello.js"), "utf8")
      const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { scripts: { start: string } }

      expect(script).toContain("console.log")
      expect(pkg.scripts.start).toBe("node hello.js")
      expect(readFileSync(join(dir, "README.md"), "utf8")).toContain("# Sample project")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("the script prints a greeting", () => {
    const dir = folder()

    try {
      writeSample(dir)
      const run = Bun.spawnSync(["node", join(dir, "hello.js"), "Sam"], { stdout: "pipe" })

      expect(run.exitCode).toBe(0)
      expect(run.stdout.toString().trim()).toBe("Hello, Sam!")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("never overwrites a file the person changed", () => {
    const dir = folder()

    try {
      writeSample(dir)
      writeFileSync(join(dir, "hello.js"), "console.log('mine')\n", "utf8")

      expect(writeSample(dir)).toEqual([])
      expect(readFileSync(join(dir, "hello.js"), "utf8")).toBe("console.log('mine')\n")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
