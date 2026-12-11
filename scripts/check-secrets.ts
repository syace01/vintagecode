/**
 * Scans every file git tracks for something shaped like a key, a token or a private key.
 * The value itself is never printed: a scan that leaks a secret while reporting it is not a scan.
 * Run: bun scripts/check-secrets.ts
 *
 * A line that must hold such a shape on purpose — a test that builds a fake key, this file's own patterns —
 * carries the marker `secretscan:allow` on the same line or the line above.
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"

const ROOT = join(import.meta.dir, "..")

const SKIP = new Set([".git", "node_modules", "dist", "out", "logs", "build", ".wrangler", ".freebuff", "watchdog"])

/** Text only: a binary file cannot be scanned, and every secret a person writes is text. */
const TEXT = /\.(ts|tsx|js|jsx|mjs|cjs|json|jsonc|md|yml|yaml|toml|txt|sh|bat|ps1|css|html|xml|dev\.vars|example)$/i

const PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  // prettier-ignore
  { name: "provider key", pattern: /\bsk-[A-Za-z0-9_-]{20,}/ },
  { name: "private key", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: "bearer token", pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/ },
  // A key always holds a digit; the field's own placeholder is `VC-XXXXX-XXXXX-XXXXX-XXXXX`.
  { name: "license key", pattern: /\bVC-(?=[A-Z0-9-]*[0-9])[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}\b/ },
  { name: "github token", pattern: /\bgh[pousr]_[A-Za-z0-9]{30,}/ },
  { name: "aws key", pattern: /\bAKIA[0-9A-Z]{16}\b/ },
]

const ALLOW = "secretscan:allow"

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
