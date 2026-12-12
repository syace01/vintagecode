import { describe, expect, test } from "bun:test"
import { writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { check, checkUpdater, compareEngine, engineSmoke, installers, NAMES, publishedFeed, readUpdater } from "./check-installer"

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

describe("the feed an installed copy asks", () => {
  const expected = "https://vintagecode-updates.pages.dev/"

  test("the packaged app asks the host the release script publishes to", () => {
    const file = join(tmpdir(), `app-update-${process.pid}.yml`)

    writeFileSync(file, "provider: generic\nurl: https://vintagecode-updates.pages.dev/\nchannel: latest\n")
    expect(publishedFeed()).toBe(expected)
    expect(readUpdater(file)).toEqual({ url: expected, channel: "latest" })
    expect(checkUpdater(readUpdater(file), expected)).toEqual([])
    expect(readUpdater(join(tmpdir(), "no-such-app-update.yml"))).toBeUndefined()
  })

  test("a plain-http url is a problem even when the host is right", () => {
    expect(checkUpdater({ url: "http://vintagecode-updates.pages.dev/", channel: "latest" }, expected)[0]).toContain(
      "not https",
    )
  })

  test("another host is an app that never updates", () => {
    const problems = checkUpdater({ url: "https://elsewhere.example/" }, expected)

    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain("elsewhere.example")
  })

  test("a channel other than latest would ask for a file nobody publishes", () => {
    expect(checkUpdater({ url: expected, channel: "beta" }, expected).join(" ")).toContain("channel is beta")
  })

  test("no app-update.yml at all is a problem, not a pass", () => {
    expect(checkUpdater(undefined, expected)).toEqual(["the app carries no app-update.yml"])
  })
})

describe("the bundled engine", () => {
  test("the CLI's own answer and the marker file agree", () => {
    expect(compareEngine("opencode v0.0.0-main-202612120137", "0.0.0-main-202612120137")).toEqual([])
  })

  test("a mismatch names both versions", () => {
    expect(compareEngine("opencode v1.0.0", "2.0.0").join(" ")).toContain('the CLI prints "opencode v1.0.0", the marker says "2.0.0"')
  })

  test("an empty marker is a problem, and so is silence", () => {
    expect(compareEngine("opencode v1", "")).toContain("opencode-cli.version is empty")
    expect(compareEngine("", "1.0.0")).toContain("the bundled CLI printed no version")
  })

  test("a folder with no engine says so, instead of passing", () => {
    expect(engineSmoke(join(import.meta.dir, "no-such-resources")).problems).toEqual(["the app carries no bundled CLI"])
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
