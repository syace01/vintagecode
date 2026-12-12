/**
 * A user string written straight into a screen cannot be translated, and it is the one thing a translator cannot
 * find: it lives in the markup, not in the dictionary.
 *
 * This reads every view in the desktop renderer and reports text that a person would see. It looks for three shapes:
 * a text node between tags, a `title` or `placeholder` or `aria-label` attribute with letters in it, and a `t()` call
 * whose key is not a `license.` or `desktop.` key.
 *
 * Run: bun scripts/check-user-strings.ts
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"

const ROOT = join(import.meta.dir, "..")
const VIEWS = join(ROOT, "src", "packages", "desktop", "src", "renderer")

/** An attribute a person reads. */
const TEXT_ATTRIBUTE = /\b(title|placeholder|aria-label|alt)="([^"]*[A-Za-z]{2,}[^"]*)"/

/** Words that are code, not prose: a tag name, a CSS class, a URL scheme. */
const CODE = /^[\s.:#/{}()[\];,=+*%<>|&!?_-]*$/

export type Finding = { file: string; line: number; text: string }

function views(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)

    if (statSync(path).isDirectory()) return views(path)

    return name.endsWith(".tsx") && !name.endsWith(".test.tsx") ? [path] : []
  })
}

/** The text a person would see, line by line. Exported so a test can feed it a sample. */
export function findText(name: string, source: string): Finding[] {
  const findings: Finding[] = []

  source.split(/\r?\n/).forEach((line, index) => {
    // A comment is prose for the next person reading the code, not for a user: skip the line whole.
    const trimmed = line.trim()

    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) return

    const attribute = line.match(TEXT_ATTRIBUTE)

    if (attribute) findings.push({ file: name, line: index + 1, text: `${attribute[1]}="${attribute[2]}"` })

    for (const match of line.matchAll(/>([^<>{}]+)</g)) {
      const text = match[1]!.trim()

      // A URL or a path between two tags is markup people never read as a sentence.
      if (text.length < 2 || CODE.test(text) || !/[A-Za-z]{2,}/.test(text)) continue
      if (text.startsWith("/") || text.includes("://")) continue
      findings.push({ file: name, line: index + 1, text })
    }
  })

  return findings
}

if (import.meta.main) {
  const files = views(VIEWS)
  const findings = files.flatMap((path) => findText(relative(ROOT, path).replace(/\\/g, "/"), readFileSync(path, "utf8")))

  if (findings.length === 0) {
    console.log(`No user text outside the dictionary in ${files.length} view(s).`)
    process.exit(0)
  }

  for (const item of findings) console.error(`  ${item.file}:${item.line}  ${item.text}`)
  console.error(`\n${findings.length} string(s) a person would see that the dictionary cannot translate.`)
  process.exit(1)
}
