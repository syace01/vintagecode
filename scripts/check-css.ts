/**
 * The stylesheet the site ships, and what in it is never used.
 *
 * One page and one stylesheet is small enough to read, and that is exactly why it rots: a class is removed from the HTML
 * and its rule stays. A rule for a class no page mentions is dead weight in every download, and it hides what the page
 * really uses.
 *
 * Run: bun scripts/check-css.ts
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..")
const SITE = join(ROOT, "site")

/** The class names a stylesheet defines: `.name` at the start of a selector. */
export function definedClasses(css: string) {
  return [...css.matchAll(/(?:^|[\s,{}])\.([a-zA-Z][\w-]*)/g)].map((match) => match[1]!).filter(Boolean)
}

/** The class names the pages mention, from `class="a b"` attributes. */
export function usedClasses(html: string) {
  return [...html.matchAll(/class="([^"]*)"/g)].flatMap((match) => match[1]!.split(/\s+/)).filter(Boolean)
}

/** Rules for a class no page uses. `:where`, `:not` and friends are read the same way, which is what we want. */
export function unused(css: string, pages: string[]) {
  const used = new Set(pages.flatMap(usedClasses))

  return [...new Set(definedClasses(css))].filter((name) => !used.has(name)).sort()
}

if (import.meta.main) {
  const pages = readdirSync(SITE)
    .filter((name) => name.endsWith(".html") || name.endsWith(".js"))
    .map((name) => readFileSync(join(SITE, name), "utf8"))

  const css = readFileSync(join(SITE, "style.css"), "utf8")
  const dead = unused(css, pages)
  const bytes = statSync(join(SITE, "style.css")).size

  console.log(`style.css ${(bytes / 1024).toFixed(1)} KB, ${new Set(definedClasses(css)).size} class(es)`)

  if (dead.length > 0) {
    console.log(`unused: ${dead.join(" ")}`)
    process.exit(1)
  }

  console.log("every class in the stylesheet is used by a page")
}
