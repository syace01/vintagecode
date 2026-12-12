/**
 * Is the deployed page the page in this repository?
 *
 * The gap this looks for is not a bug in a file: it is a file that changed and was never deployed. That happened here
 * (2026-12-12): the live page was 5,009 bytes against 5,649 in the tree, so the skip link, the "Your data" section and
 * `site/_headers` were all in git and none of them was on the site. Nothing in a build can see that, so it runs on a
 * clock from outside.
 *
 * Run: bun scripts/check-live.ts https://vintagecode.pages.dev site/index.html
 */
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"

/** Line endings are not the page; a checkout on Windows must not read as a difference. */
export function normalize(text: string) {
  return text.replace(/\r\n/g, "\n")
}

export function digest(text: string) {
  return createHash("sha256").update(normalize(text)).digest("hex").slice(0, 12)
}

export type Comparison = { same: boolean; localBytes: number; liveBytes: number; local: string; live: string }

export function compare(local: string, live: string): Comparison {
  return {
    same: digest(local) === digest(live),
    localBytes: Buffer.byteLength(local),
    liveBytes: Buffer.byteLength(live),
    local: digest(local),
    live: digest(live),
  }
}

/** What the live page said about itself, so a report can name the difference without printing the page. */
export function describe(result: Comparison) {
  if (result.same) return `same (${result.localBytes} bytes, ${result.local})`

  return `different: this tree ${result.localBytes} bytes (${result.local}), live ${result.liveBytes} bytes (${result.live})`
}

if (import.meta.main) {
  const [url, file] = process.argv.slice(2)

  if (!url || !file) {
    console.error("Use: bun scripts/check-live.ts <url> <local file>")
    process.exit(2)
  }

  const response = await fetch(url, { headers: { "cache-control": "no-cache" } }).catch((error: unknown) => {
    console.error(`bad ${url}: ${String(error)}`)
    process.exit(1)
  })

  if (!response.ok) {
    console.error(`bad ${url}: status ${response.status}`)
    process.exit(1)
  }

  const result = compare(readFileSync(file, "utf8"), await response.text())

  if (result.same) {
    console.log(`ok  ${url}  ${describe(result)}`)
    process.exit(0)
  }

  console.error(`bad ${url}  ${describe(result)}`)
  console.error("    the page changed in this tree and was not deployed, or the address points at another copy")
  process.exit(1)
}
