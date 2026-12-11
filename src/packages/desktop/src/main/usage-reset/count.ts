import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const name = "usage-reset-count.json"

/**
 * How many resets this machine has started, counting this one. A missing or broken file starts at 1, so
 * the number never lies about a run that already happened. It is local only: nothing is sent anywhere.
 */
export function bumpResetCount(dir: string) {
  const count = readResetCount(dir) + 1

  try {
    writeFileSync(join(dir, name), JSON.stringify({ count }), "utf8")
  } catch {}

  return count
}

/** The last count a start wrote. A boot reads it to name the run in its own log line. */
export function readResetCount(dir: string) {
  try {
    const value = JSON.parse(readFileSync(join(dir, name), "utf8")) as { count?: unknown }

    if (typeof value.count === "number" && Number.isFinite(value.count) && value.count >= 0) return value.count
  } catch {}

  return 0
}
