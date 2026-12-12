/**
 * Removes what a build leaves behind, so the next one starts from the same place as a fresh clone.
 *
 * A stale `dist` is how an old renderer ends up inside a new installer. This deletes the build output and the caches
 * that can hide a change, and nothing else: no source, no lockfile, no `.dev.vars`.
 *
 * Run: bun scripts/clean.ts            (says what it would remove)
 *      bun scripts/clean.ts --write    (removes it)
 */
import { existsSync, rmSync, statSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..")

/** Build output and caches only. `node_modules` is not here: removing it needs a network to restore. */
export const TARGETS = [
  "src/packages/desktop/dist",
  "src/packages/desktop/out",
  "src/packages/cli/dist",
  "src/packages/app/dist",
  "keystore/.wrangler",
  "fuzz-600s.log",
]

export function present(dir = ROOT) {
  return TARGETS.filter((target) => existsSync(join(dir, target)))
}

if (import.meta.main) {
  const write = process.argv.includes("--write")
  const found = present()

  if (found.length === 0) {
    console.log("Nothing to clean.")
    process.exit(0)
  }

  for (const target of found) {
    if (!write) {
      const size = existsSync(join(ROOT, target)) ? statSync(join(ROOT, target)).size : 0

      console.log(`would remove ${target}${size ? ` (${size} bytes)` : ""}`)
      continue
    }

    rmSync(join(ROOT, target), { recursive: true, force: true })
    console.log(`removed ${target}`)
  }

  if (!write) console.log(`\n${found.length} path(s). Run with --write to remove them.`)
}
