// The landing page and the update feed, checked as files. These are the parts of the release a test can see without
// a network: one page, one stylesheet, no third-party script, and a feed whose version, tag and file name agree.

import { describe, expect, test } from "bun:test"
import { readFileSync, statSync } from "node:fs"
import { join } from "node:path"

const SITE = join(import.meta.dir, "..", "site")
const page = readFileSync(join(SITE, "index.html"), "utf8")
const css = readFileSync(join(SITE, "style.css"), "utf8")
const redirects = readFileSync(join(SITE, "updates", "_redirects"), "utf8")
const feed = readFileSync(join(SITE, "updates", "latest.yml"), "utf8")

const tagInRedirects = redirects.match(/\/download\/(v[\d.]+)\//)?.[1]
const versionInFeed = feed.match(/^version:\s*([\d.]+)$/m)?.[1]

describe("the landing page", () => {
  test("one h1, so a reader and a crawler agree on the title", () => {
    expect(page.match(/<h1\b/g) ?? []).toHaveLength(1)
  })

  test("no third-party script or stylesheet", () => {
    expect(page).not.toContain("<script")
    for (const match of page.matchAll(/(?:src|href)="(https?:[^"]+)"/g)) {
      // A link a person follows is fine; a resource the page loads from elsewhere is not.
      const tag = page.slice(Math.max(0, (match.index ?? 0) - 40), match.index ?? 0)

      expect({ url: match[1], resource: /<(script|link|img|iframe)/i.test(tag) }).toEqual({
        url: match[1],
        resource: false,
      })
    }
  })

  test("the page and its stylesheet are under 100 KB together", () => {
    const bytes = statSync(join(SITE, "index.html")).size + statSync(join(SITE, "style.css")).size

    expect(bytes).toBeLessThan(100 * 1024)
    // The stylesheet is the only thing the page loads, so its size is the page's size.
    expect(page).toContain('href="style.css"')
    expect(css.length).toBeGreaterThan(100)
  })

  test("a download link that is not empty", () => {
    // The button people press; an empty href reloads the page and looks like a broken release.
    expect(page).toMatch(/href="https:\/\/github\.com\/[^"]+\/releases\/latest"/)
    expect(page).not.toMatch(/href=""/)
    expect(page).not.toMatch(/href="#"\s*>\s*Download/i)
  })

  test("every image has alt text", () => {
    // No image on the page today; the rule holds for the day one arrives.
    for (const tag of page.match(/<img\b[^>]*>/g) ?? []) expect(tag).toMatch(/\balt="[^"]*"/)
  })

  test("every link has text, not only an icon", () => {
    for (const match of page.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)) {
      const [whole, inner] = [match[0], match[1] ?? ""]
      const text = inner.replace(/<[^>]+>/g, "").trim()
      const labelled = /\baria-label="[^"]+"/.test(whole)

      // An icon-only link needs a label, or a screen reader reads the file name of the image.
      expect({ text, labelled, ok: text.length > 0 || labelled }).toEqual({ text, labelled, ok: true })
    }
  })
})

// A 360 px phone: the narrowest screen the page claims to work on. A fixed width wider than that is the one thing a
// browser cannot fix, so it is the one thing a file can prove.
describe("a 360 px screen", () => {
  const narrow = css.slice(css.indexOf("@media (max-width: 420px)"))

  test("no rule sets a width wider than a phone", () => {
    const fixed = [...css.matchAll(/(?:^|[;\s{])((?:min-)?width):\s*(\d+)px/g)].map((match) => Number(match[2]))

    // The rule has to look at something: a regex that matches nothing passes every file.
    expect(fixed.length).toBeGreaterThan(0)
    for (const px of fixed) expect(px).toBeLessThanOrEqual(360)
  })

  test("the nav wraps instead of running off the side", () => {
    // Four links and the brand are wider than the screen at the 640 px setting, so this block must exist.
    expect(css).toContain("@media (max-width: 420px)")
    expect(narrow.slice(0, 1200)).toContain("flex-wrap: wrap")
  })

  test("the buttons take the full width, which is the easier target", () => {
    expect(narrow.slice(0, 1200)).toContain("width: 100%")
  })
})

// A system set to light: the page must not keep a dark value on a white field, and the one place that would break is a
// colour the dark rule sets and the light rule forgets.
describe("a light system", () => {
  const dark = css.slice(css.indexOf(":root"), css.indexOf("@media"))
  const light = css.slice(css.indexOf("@media (prefers-color-scheme: light)"))

  test("the light block exists, and it switches the page's own scheme", () => {
    expect(light.length).toBeGreaterThan(0)
    expect(light.slice(0, 600)).toContain("color-scheme: light")
  })

  test("every colour the dark rule sets is set again for light", () => {
    const darkVars = [...dark.matchAll(/(--[\w-]+):/g)].map((match) => match[1]!)
    const lightVars = new Set([...light.matchAll(/(--[\w-]+):/g)].map((match) => match[1]!))

    expect(darkVars.length).toBeGreaterThan(0)
    for (const name of darkVars) expect({ name, set: lightVars.has(name) }).toEqual({ name, set: true })
  })

  test("the sticky nav and a filled button do not keep a dark colour", () => {
    expect(light.slice(0, 1200)).toContain(".nav")
    expect(light.slice(0, 1200)).toContain(".primary")
  })
})

// The static half of an accessibility check: what a file can prove without a browser. Colour contrast, tab order and
// what a screen reader actually says need one, and those are on the manual list in `docs/manual-checks.md`.
describe("accessibility of the page", () => {
  test("the page names its language", () => {
    expect(page).toMatch(/<html lang="en"/)
  })

  test("the page has a title a tab shows", () => {
    const title = page.match(/<title>([^<]+)<\/title>/)?.[1] ?? ""

    expect(title.length).toBeGreaterThan(10)
  })

  test("the content sits in a main landmark", () => {
    expect(page.match(/<main\b/g) ?? []).toHaveLength(1)
  })

  test("keyboard focus is visible", () => {
    expect(css).toMatch(/:focus-visible/)
    expect(css).toMatch(/outline:\s*2px solid/)
  })

  test("the heading levels do not skip", () => {
    const levels = [...page.matchAll(/<h([1-6])\b/g)].map((match) => Number(match[1]))

    levels.forEach((level, index) => {
      if (index === 0) return
      expect(level - levels[index - 1]!).toBeLessThanOrEqual(1)
    })
  })
})

describe("the update feed", () => {
  test("the version, the tag in the redirect and the file name agree", () => {
    expect(versionInFeed).toMatch(/^\d+\.\d+\.\d+$/)
    expect(tagInRedirects).toBe(`v${versionInFeed}`)
    expect(redirects).toContain(`VintageCode-Setup-${versionInFeed}-win-x64.exe`)
  })

  test("the feed names the file the installer is published under", () => {
    expect(feed).toContain("path: vintagecode-desktop-win-x64.exe")
    expect(redirects).toContain("/vintagecode-desktop-win-x64.exe")
  })

  test("the feed carries a sha512 and a size for the installer", () => {
    expect(feed).toMatch(/sha512:\s*\S{40,}/)
    expect(feed).toMatch(/size:\s*\d{5,}/)
  })
})
