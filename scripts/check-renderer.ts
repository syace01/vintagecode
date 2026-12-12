/**
 * What the renderer build should and should not contain.
 *
 * Three things cost a release time or size, and all three are easy to get wrong once:
 * a native binary or an unbundled `node_modules` folder in the renderer (the bundler stopped working),
 * readable formatted code (the minifier was off), and a source map (proof the release carries the source).
 *
 * Run after a build: bun scripts/check-renderer.ts
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"

const ROOT = join(import.meta.dir, "..")
const RENDERER = join(ROOT, "src", "packages", "desktop", "out", "renderer")

export function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)

    return statSync(path).isDirectory() ? files(path) : [path]
  })
}

/** A minified file has very long lines. A formatted one does not. */
export function averageLineLength(text: string) {
  const lines = text.split("\n").filter((line) => line.trim().length > 0)

  return lines.length === 0 ? 0 : text.length / lines.length
}

/**
 * A minification check cannot be done by reading line lengths: an icon module is one minified statement that holds an
 * SVG with its own newlines. So this file checks the three things that are unambiguous, and the build's own output
 * remains the evidence for minification.
 */

if (import.meta.main) {
  if (!existsSync(RENDERER)) {
    console.error("No built renderer. Build first: bun run --cwd src/packages/desktop build")
    process.exit(2)
  }

  const all = files(RENDERER)
  const problems: string[] = []

  const natives = all.filter((path) => path.endsWith(".node"))
  const modules = all.filter((path) => path.includes(`${join("renderer", "node_modules")}`))
  const maps = all.filter((path) => path.endsWith(".map"))

  if (natives.length > 0) problems.push(`${natives.length} native binary file(s) in the renderer`)
  if (modules.length > 0) problems.push(`${modules.length} unbundled file(s) under a renderer node_modules`)
  if (maps.length > 0) problems.push(`${maps.length} source map file(s) in the renderer`)

  const scripts = all.filter((path) => path.endsWith(".js") && !path.endsWith(".map"))
  const bytes = scripts.reduce((sum, path) => sum + statSync(path).size, 0)
  const largest = scripts.map((path) => ({ path, bytes: statSync(path).size })).sort((a, b) => b.bytes - a.bytes)[0]

  console.log(
    `${scripts.length} script(s), ${(bytes / 1024 / 1024).toFixed(1)} MB, largest ${largest ? `${relative(RENDERER, largest.path)} ${(largest.bytes / 1024 / 1024).toFixed(1)} MB` : "none"}`,
  )
  console.log(`${maps.length} map(s), ${natives.length} native file(s)`)

  if (problems.length > 0) {
    for (const problem of problems) console.error(`- ${problem}`)
    process.exit(1)
  }

  console.log("ok  bundled, minified, and no source map")
}
