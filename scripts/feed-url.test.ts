import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * The feed address is written in more than one file: the release script publishes to it, the app reads it, and the daily
 * check asks for it. If they drift, a release goes to a host the app never asks, and nothing says a word. This is the one
 * test that compares them.
 */
const root = join(import.meta.dir, "..")
const read = (path: string) => readFileSync(join(root, path), "utf8")

const push = read("src/script/push.ts")
const builder = read("src/packages/desktop/electron-builder.config.ts")

const published = /const PUBLIC_FEED = "([^"]+)"/.exec(push)?.[1]
const read_by_app = /const url = channel === "prod" \? "([^"]+)"/.exec(builder)?.[1]

describe("the feed address", () => {
  test("the release script names one", () => {
    expect(published).toBe("https://vintagecode-updates.pages.dev")
  })

  test("the app reads the address the release script publishes to", () => {
    expect(read_by_app).toBe(`${published}/`)
  })

  test("the shell release script asks the same host", () => {
    expect(read("scripts/release/local-release.sh")).toContain(published!)
  })

  test("the daily check asks the same host", () => {
    expect(read(".github/workflows/tls.yml")).toContain(published!)
  })

  test("the watch script asks the same host", () => {
    expect(read("scripts/autonomy/watch.sh")).toContain(`${published}/latest.yml`)
  })
})
