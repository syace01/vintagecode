/**
 * How big the renderer is, and whether it grew without anyone deciding to.
 *
 * A renderer is the part a person waits for: it is read from disk on every start and shipped in every installer. Ten
 * percent is the line — small enough to notice a heavy dependency that arrived by accident, large enough that a normal
 * change passes. The baseline lives in `bundle-size.json` beside this file, so a release can be compared with the last
 * one without building twice.
 *
 * Run: bun scripts/bundle-size.ts            (report)
 *      bun scripts/bundle-size.ts --write    (record the current size as the baseline)
 *      bun scripts/bundle-size.ts --check    (exit 1 if the renderer grew by 10 percent or more)
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"

const ROOT = join(import.meta.dir, "..")
const RENDERER = join(ROOT, "src", "packages", "desktop", "out", "renderer")
const BASELINE = join(ROOT, "bundle-size.json")

export const GROWTH_LIMIT = 0.1

export type Sizes = { js: number; css: number; map: number; other: number; files: Record<string, number> }

export function measure(dir = RENDERER): Sizes | undefined {
  if (!existsSync(dir)) return undefined

  const sizes: Sizes = { js: 0, css: 0, map: 0, other: 0, files: {} }

  const walk = (path: string) => {
    for (const name of readdirSync(path)) {
      const full = join(path, name)

      if (statSync(full).isDirectory()) {
        walk(full)
        continue
      }

      const bytes = statSync(full).size
      const key = relative(dir, full).replace(/\\/g, "/")

      sizes.files[key] = bytes

      if (name.endsWith(".map")) sizes.map += bytes
      else if (name.endsWith(".js")) sizes.js += bytes
      else if (name.endsWith(".css")) sizes.css += bytes
      else sizes.other += bytes
    }
  }

  walk(dir)

  return sizes
}

/** What is read on every start: the scripts and the stylesheet. A map is not shipped in a release. */
export function shipped(sizes: Sizes) {
  return sizes.js + sizes.css
}

export function compare(now: Sizes, before: Sizes) {
  const growth = before && shipped(before) > 0 ? shipped(now) / shipped(before) - 1 : 0
  const grew = Object.entries(now.files)
    .filter(([name]) => !name.endsWith(".map"))
    .map(([name, bytes]) => ({ name, bytes, before: before.files[name] ?? 0 }))
    .filter((file) => file.before > 0 && file.bytes / file.before - 1 >= GROWTH_LIMIT)
    .sort((a, b) => b.bytes - a.bytes)

  return { growth, over: growth >= GROWTH_LIMIT, grew }
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`

if (import.meta.main) {
  const sizes = measure()

  if (!sizes) {
    console.error(`No built renderer at ${relative(ROOT, RENDERER)}. Build it first: bun run --cwd src/packages/desktop build`)
    process.exit(2)
  }

  const report = { at: new Date().toISOString(), js: sizes.js, css: sizes.css, map: sizes.map, files: sizes.files }

  if (process.argv.includes("--write")) {
    writeFileSync(BASELINE, JSON.stringify(report, null, 2) + "\n")
    console.log(`Wrote ${relative(ROOT, BASELINE)}: ${mb(shipped(sizes))} of script and style`)
    process.exit(0)
  }

  console.log(`script ${mb(sizes.js)}  style ${mb(sizes.css)}  map ${mb(sizes.map)}  other ${mb(sizes.other)}`)
  console.log(`shipped ${mb(shipped(sizes))} in ${Object.keys(sizes.files).length} file(s)`)

  if (!existsSync(BASELINE)) {
    console.log("No baseline yet: run with --write to record this size.")
    process.exit(0)
  }

  const before = JSON.parse(readFileSync(BASELINE, "utf8")) as Sizes
  const result = compare(sizes, before)

  console.log(`against the baseline: ${(result.growth * 100).toFixed(1)} % (limit ${GROWTH_LIMIT * 100} %)`)

  for (const file of result.grew) console.log(`  grew: ${file.name} ${mb(file.before)} -> ${mb(file.bytes)}`)

  if (process.argv.includes("--check") && result.over) {
    console.error("\nThe renderer grew past the limit. Either the change is worth it (record a new baseline) or it is not.")
    process.exit(1)
  }
}
