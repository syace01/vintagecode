import { describe, expect, test } from "bun:test"
import { join } from "node:path"
import { check, installers, NAMES } from "./check-installer"

const good = { path: "x.exe", bytes: 211.5 * 1024 * 1024, productName: "VintageCode", fileVersion: "2.3.0" }

describe("checking an installer", () => {
  test("a prod installer with the right name, version and size passes", () => {
    expect(check(good, { channel: "prod", version: "2.3.0" }).problems).toEqual([])
  })

  test("the dev name on a prod build is the trap that shipped once", () => {
    const wrong = { ...good, productName: "VintageCode Dev" }

    expect(check(wrong, { channel: "prod", version: "2.3.0" }).problems).toEqual([
      'product name is "VintageCode Dev", expected "VintageCode"',
    ])
  })

  test("a version that does not match package.json is a bug report nobody can place", () => {
    const stale = { ...good, fileVersion: "2.2.9" }

    expect(check(stale, { channel: "prod", version: "2.3.0" }).problems).toContain(
      'file version is "2.2.9", expected "2.3.0"',
    )
  })

  test("250 MB is the line, and it fails on it", () => {
    expect(check({ ...good, bytes: 250 * 1024 * 1024 }, { channel: "prod", version: "2.3.0" }).problems).toHaveLength(1)
    expect(check({ ...good, bytes: 249.9 * 1024 * 1024 }, { channel: "prod", version: "2.3.0" }).problems).toEqual([])
  })

  test("a missing name is a problem, not a pass", () => {
    expect(check({ path: "x.exe", bytes: 1, fileVersion: "2.3.0" }, { channel: "dev", version: "2.3.0" }).problems[0]).toContain(
      "missing",
    )
  })

  test("the three channel names are the three the config uses", () => {
    expect(NAMES).toEqual({ prod: "VintageCode", dev: "VintageCode Dev", beta: "VintageCode Beta" })
  })
})

describe("finding the installer", () => {
  test("a folder that is not there is an empty list, not a crash", () => {
    expect(installers(join(import.meta.dir, "no-such-dist"))).toEqual([])
  })

  test("the uninstaller is never taken for the installer", () => {
    for (const path of installers()) expect(path).not.toContain("__uninstaller")
  })
})
