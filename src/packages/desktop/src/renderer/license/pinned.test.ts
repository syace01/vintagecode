import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * The app pins the public key and the kid. The worker signs with the same pair, and its local development file
 * holds them. A rotation done in one place only is invisible until a build refuses every lease it is given, so
 * this test compares the two when the local file is there.
 *
 * The file is gitignored and absent on a fresh clone and in CI, so the test skips there rather than fail.
 */
const here = import.meta.dir
const config = join(here, "config.ts")
const worker = join(here, "../../../../../../keystore/.dev.vars")

/** The first quoted string after the name: the value may sit under a `||` fallback, as the public key does. */
function pinned(text: string, name: string) {
  const at = text.indexOf(name)

  if (at < 0) return undefined

  return text.slice(at + name.length).match(/"([^"]+)"/)?.[1]
}

function workerValue(text: string, name: string) {
  const line = text.split(/\r?\n/).find((item) => item.trim().startsWith(`${name}=`))

  return line?.slice(line.indexOf("=") + 1).trim()
}

const present = existsSync(worker)

describe("the pinned license key", () => {
  test("the app's config names both values", () => {
    const text = readFileSync(config, "utf8")

    expect(pinned(text, "LICENSE_PUBLIC_KEY")).toMatch(/^[A-Za-z0-9+/=]{20,}$/)
    expect(pinned(text, "LICENSE_KID")).toMatch(/^vc-[a-z0-9]+$/)
  })

  test.skipIf(!present)("the same public key is in the worker's local file", () => {
    expect(workerValue(readFileSync(worker, "utf8"), "LICENSE_PUBLIC_KEY")).toBe(
      pinned(readFileSync(config, "utf8"), "LICENSE_PUBLIC_KEY"),
    )
  })

  test.skipIf(!present)("the same kid is in the worker's local file", () => {
    expect(workerValue(readFileSync(worker, "utf8"), "LICENSE_KID")).toBe(
      pinned(readFileSync(config, "utf8"), "LICENSE_KID"),
    )
  })
})
