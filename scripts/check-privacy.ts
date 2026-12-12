/**
 * The promises in `PRIVACY.md`, checked against the files.
 *
 * A privacy page is a set of claims about code. Three of them can be read from a file without a browser: the page makes
 * no third-party request, sets no cookie, and carries no tracking pixel. The fourth needs the turn of a phrase: the
 * app's crash reporting must stay off unless a DSN is baked in.
 *
 * Run: bun scripts/check-privacy.ts
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..")
const SITE = join(ROOT, "site")

export type Request = { tag: string; url: string; thirdParty: boolean }

/** Every request a page makes by itself: a script, a stylesheet, an image, a font, a frame. An anchor is a click, not a request. */
export function requests(html: string, css: string): Request[] {
  const found: Request[] = []

  const push = (tag: string, url: string) =>
    found.push({ tag, url, thirdParty: /^(https?:)?\/\//i.test(url) || /^[a-z]+:/i.test(url) })

  for (const match of html.matchAll(/<(script|img|iframe|source|video|audio)\b[^>]*\bsrc="([^"]+)"/gi))
    push(match[1]!, match[2]!)

  for (const match of html.matchAll(/<link\b[^>]*\bhref="([^"]+)"/gi)) push("link", match[1]!)

  for (const match of css.matchAll(/url\((['"]?)([^)'"]+)\1\)/g)) push("css url", match[2]!)

  return found
}

/** A cookie is written by `document.cookie`, by a `Set-Cookie` header, or by a page that ships no JavaScript at all. */
export function writesCookie(text: string) {
  return /document\.cookie|Set-Cookie|cookieStore/.test(text)
}

if (import.meta.main) {
  const page = readFileSync(join(SITE, "index.html"), "utf8")
  const css = readFileSync(join(SITE, "style.css"), "utf8")
  const problems: string[] = []

  const list = requests(page, css)
  const thirdParty = list.filter((item) => item.thirdParty)

  console.log(`${list.length} request(s) from the page, ${thirdParty.length} to another host`)

  for (const item of list) console.log(`  ${item.thirdParty ? "third party" : "own"}  ${item.tag} ${item.url}`)

  if (thirdParty.length > 0) problems.push(`a third party is loaded: ${thirdParty.map((item) => item.url).join(", ")}`)
  if (writesCookie(page)) problems.push("the page writes a cookie")
  if (/<script\b/i.test(page)) problems.push("the page ships a script, so check what it does")
  if (/<img\b/i.test(page)) problems.push("the page ships an image, which could be a tracking pixel")
  if (/fonts\.googleapis|fonts\.gstatic|@font-face/.test(css)) problems.push("the stylesheet loads a webfont")

  // The crash reporter stays inert without a DSN.
  const sentry = readFileSync(join(ROOT, "src/packages/desktop/src/renderer/startup/sentry.ts"), "utf8")

  if (!/if \(!import\.meta\.env\.VITE_SENTRY_DSN\) return/.test(sentry))
    problems.push("the crash reporter no longer stops when no DSN is set")

  if (problems.length > 0) {
    for (const problem of problems) console.error(`- ${problem}`)
    process.exit(1)
  }

  console.log("ok  no third-party request, no cookie, no tracking pixel, no webfont, no crash upload")
}
