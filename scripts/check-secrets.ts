/**
 * Scans every file git tracks for something shaped like a key, a token or a private key.
 * The value itself is never printed: a scan that leaks a secret while reporting it is not a scan.
 * Run: bun scripts/check-secrets.ts
 *
 * A line that must hold such a shape on purpose — a test that builds a fake key, this file's own patterns —
 * carries the marker `secretscan:allow` on the same line or the line above.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"

const ROOT = join(import.meta.dir, "..")

const SKIP = new Set([".git", "node_modules", "dist", "out", "logs", "build", ".wrangler", ".freebuff", "watchdog"])

/** Text only: a binary file cannot be scanned, and every secret a person writes is text. */
const TEXT = /\.(ts|tsx|js|jsx|mjs|cjs|json|jsonc|md|yml|yaml|toml|txt|sh|bat|ps1|css|html|xml|dev\.vars|example)$/i

import { ALLOW, PATTERNS } from "./secrets-patterns"

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return []
    const path = join(dir, name)

    if (statSync(path).isDirectory()) return files(path)

    return name === ".dev.vars" || TEXT.test(name) ? [path] : []
  })
}

const found: Array<{ file: string; line: number; name: string }> = []

for (const file of files(ROOT)) {
  // `.dev.vars` is gitignored and holds the real values on purpose; the scan covers what is committed.
  if (file.endsWith(".dev.vars")) continue
  const lines = readFileSync(file, "utf8").split("\n")

  lines.forEach((line, index) => {
    if (line.includes(ALLOW) || lines[index - 1]?.includes(ALLOW)) return

    for (const { name, pattern } of PATTERNS) {
      if (pattern.test(line)) found.push({ file: relative(ROOT, file).replace(/\\/g, "/"), line: index + 1, name })
    }
  })
}

/**
 * The packed app, scanned before it is uploaded.
 *
 * The tracked files can be clean while the bundle carries an inlined value, because the build writes files that git
 * never sees. This reads the `app.asar` in chunks and reports only which family of secret it found, never the value.
 */
async function scanPacked(file: string) {
  const hits = new Set<string>()
  const reader = Bun.file(file).stream().getReader()
  const decoder = new TextDecoder("latin1")
  let carry = ""

  for (;;) {
    const { done, value } = await reader.read()
    const text = carry + decoder.decode(value, { stream: true })

    for (const { name, pattern } of PATTERNS) if (pattern.test(text)) hits.add(name)

    // A pattern can straddle a chunk edge, so the tail is read again with the next one.
    carry = text.slice(-256)
    if (done) break
  }

  return [...hits]
}

if (process.argv.includes("--packed")) {
  const packed = join(ROOT, "src", "packages", "desktop", "dist", "win-unpacked", "resources", "app.asar")

  if (!existsSync(packed)) {
    console.error("No packed app to scan. Build one first (`bun run build` in src/packages/desktop).")
    process.exit(2)
  }

  const bytes = statSync(packed).size
  const hits = await scanPacked(packed)

  if (hits.length > 0) {
    console.error(`The packed app holds something shaped like a secret (${(bytes / 1024 / 1024).toFixed(1)} MB scanned):`)
    for (const name of hits) console.error(`  ${name}`)
    console.error("\nThe value is not printed. Find it in the renderer or main bundle, then rotate it if it is real.")
    process.exit(1)
  }

  console.log(`ok  the packed app holds no key shape (${(bytes / 1024 / 1024).toFixed(1)} MB scanned)`)
  process.exit(0)
}

/** A test or a story builds a fake key on purpose; a real key in one is still a leak, so it stays reported. */
const fixture = (file: string) => /(^|\/)(test|__fixtures__|stories)\//.test(file) || /\.(test|stories)\./.test(file)

const real = found.filter((item) => !fixture(item.file))

for (const item of found.filter((item) => fixture(item.file))) {
  console.log(`  fake in a test: ${item.file}:${item.line}  (${item.name})`)
}

if (real.length === 0) {
  console.log(`No secret shape found outside the tests (${found.length} fake value(s) in tests, listed above).`)
  process.exit(0)
}

console.error(`Found ${real.length} line(s) that look like a real secret:`)

for (const item of real) console.error(`  ${item.file}:${item.line}  (${item.name})`)

console.error(`\nIf one is a real secret: remove it, rotate it, then fix the history.`)
console.error(`If it is a fake value on purpose: add ${ALLOW} on that line.`)
process.exit(1)
