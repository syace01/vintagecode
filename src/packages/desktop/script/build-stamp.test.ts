import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { buildStamp, NO_COMMIT } from "./build-stamp"

describe("the build stamp", () => {
  test("CI's commit is used as it is", () => {
    expect(buildStamp({ VINTAGECODE_COMMIT: "abc1234" }, () => "9999999")).toBe("abc1234")
  })

  test("a local build falls back to the commit it was made from", () => {
    expect(buildStamp({}, () => "def5678\n")).toBe("def5678")
  })

  test("a folder with no git says so instead of shipping an empty string", () => {
    expect(buildStamp({}, () => "")).toBe(NO_COMMIT)
    expect(buildStamp({}, () => "")).not.toBe("")
  })

  test("a whitespace value is not a commit", () => {
    expect(buildStamp({ VINTAGECODE_COMMIT: "   " }, () => "def5678")).toBe("def5678")
  })

  test("a failing git is a value, not a thrown error", () => {
    expect(
      buildStamp({}, () => {
        throw new Error("not a repository")
      }),
    ).toBe(NO_COMMIT)
  })

  test("the renderer build defines the stamp, so the bundle always holds one", () => {
    const config = readFileSync(join(import.meta.dir, "..", "electron.vite.config.ts"), "utf8")

    expect(config).toContain('"import.meta.env.VINTAGECODE_COMMIT"')
    expect(config).toContain("buildStamp()")
  })
})
