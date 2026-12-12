/**
 * The accessibility of the landing page, as far as a file can answer.
 *
 * Contrast is arithmetic: two colours give one ratio, and 4.5:1 is the line for body text. Headings, landmarks, a skip
 * link and a visible focus ring are structure: either the file has them or it does not. What this cannot answer — how a
 * screen reader reads the page, what a person sees at 200 % zoom — is in `docs/manual-checks.md`.
 *
 * Run: bun scripts/check-a11y.ts
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..")
const SITE = join(ROOT, "site")

/** WCAG 2.x: relative luminance of an sRGB colour, then the ratio between two. */
export function luminance(hex: string) {
  const value = hex.replace("#", "")
  const full = value.length === 3 ? value.split("").map((char) => char + char).join("") : value
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16) / 255) as [number, number, number]

  const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)

  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export function contrast(a: string, b: string) {
  const [first, second] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]

  return (first + 0.05) / (second + 0.05)
}

/** The colours a stylesheet declares as custom properties, so a pair can be named instead of copied. */
export function variables(css: string) {
  return Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{3,8})/g)].map((match) => [match[1]!, match[2]!]))
}

/** Heading levels in document order, so a skipped level can be seen. */
export function headings(html: string) {
  return [...html.matchAll(/<h([1-6])\b/g)].map((match) => Number(match[1]))
}

export function skipsALevel(levels: number[]) {
  return levels.some((level, i) => i > 0 && level - levels[i - 1]! > 1)
}

if (import.meta.main) {
  const html = readFileSync(join(SITE, "index.html"), "utf8")
  const css = readFileSync(join(SITE, "style.css"), "utf8")
  const vars = variables(css)
  const problems: string[] = []

  const check = (ok: boolean, message: string) => {
    if (!ok) problems.push(message)
  }

  // Structure.
  const levels = headings(html)

  check((html.match(/<h1\b/g) ?? []).length === 1, "the page must have exactly one h1")
  check(!skipsALevel(levels), `heading levels skip a step: ${levels.join(" ")}`)
  check(/<header\b/.test(html), "no header landmark")
  check(/<main\b/.test(html), "no main landmark")
  check(/<footer\b/.test(html), "no footer landmark")
  check(/class="skip"/.test(html) && /href="#main"/.test(html), "no skip link to the main content")
  check(/<main id="main"/.test(html), "the main element has no id=\"main\", so a skip link cannot point at it")
  check(/focus-visible/.test(css), "no visible focus ring")

  // Motion.
  check(/prefers-reduced-motion/.test(css), "no prefers-reduced-motion block")

  // Contrast, for the pairs the page actually paints.
  const pairs: Array<[string, string, string, number]> = [
    ["text", vars.text!, vars.bg!, 4.5],
    ["muted", vars.muted!, vars.surface!, 4.5],
    ["faint", vars.faint!, vars.bg!, 4.5],
    ["accent on background", vars.accent!, vars.bg!, 3],
  ]

  for (const [name, foreground, background, line] of pairs) {
    if (!foreground || !background) {
      problems.push(`colour ${name} is not a hex value, so its contrast cannot be read`)
      continue
    }

    const ratio = contrast(foreground, background)
    const ok = ratio >= line

    console.log(`${ok ? "ok  " : "FAIL"} ${name.padEnd(20)} ${foreground} on ${background}  ${ratio.toFixed(2)}:1 (line ${line})`)

    if (!ok) problems.push(`${name} is ${ratio.toFixed(2)}:1, under ${line}:1`)
  }

  // Hit targets: a link whose box cannot reach 32 px is hard to hit on a phone.
  check(/min-height:\s*(3[2-9]|[4-9]\d)px/.test(css), "no link or button declares a 32 px minimum height")

  if (problems.length > 0) {
    console.error("")
    for (const problem of problems) console.error(`- ${problem}`)
    process.exit(1)
  }

  console.log("\nok  structure, contrast, motion and hit targets")
}
