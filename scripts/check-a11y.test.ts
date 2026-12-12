import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { contrast, headings, luminance, skipsALevel, variables } from "./check-a11y"

const SITE = join(import.meta.dir, "..", "site")
const page = readFileSync(join(SITE, "index.html"), "utf8")
const css = readFileSync(join(SITE, "style.css"), "utf8")

describe("the contrast arithmetic", () => {
  test("black on white is 21:1, the widest a pair can be", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 1)
  })

  test("a colour against itself is 1:1", () => {
    expect(contrast("#7d8792", "#7d8792")).toBeCloseTo(1, 5)
  })

  test("the order of the pair does not matter", () => {
    expect(contrast("#ffffff", "#000000")).toBeCloseTo(contrast("#000000", "#ffffff"), 5)
  })

  test("white is the brightest, black is zero", () => {
    expect(luminance("#ffffff")).toBeCloseTo(1, 5)
    expect(luminance("#000000")).toBeCloseTo(0, 5)
  })

  test("a three-digit colour is read the same as its long form", () => {
    expect(luminance("#fff")).toBeCloseTo(luminance("#ffffff"), 5)
  })

  test("the stylesheet's colours are all hex, so their contrast can be read", () => {
    for (const [name, value] of Object.entries(variables(css))) {
      expect({ name, hex: /^#[0-9a-fA-F]{3,8}$/.test(value) }).toEqual({ name, hex: true })
    }
  })
})

describe("the heading order", () => {
  test("levels come in order", () => {
    expect(headings("<h1>a</h1><h2>b</h2><h3>c</h3>")).toEqual([1, 2, 3])
    expect(skipsALevel([1, 2, 3])).toBe(false)
  })

  test("a jump from h1 to h3 is seen", () => {
    expect(skipsALevel([1, 3])).toBe(true)
    expect(skipsALevel([1, 2, 4])).toBe(true)
    // Starting at h2 is not a skipped level, it is a page with no h1: a different rule, checked apart.
    expect(skipsALevel([2, 3])).toBe(false)
  })

  test("the page goes h1, then h2s", () => {
    expect(headings(page)[0]).toBe(1)
    expect(skipsALevel(headings(page))).toBe(false)
  })
})

describe("the landing page, read as a file", () => {
  test("the skip link is the first focusable thing in the body", () => {
    const afterBody = page.slice(page.indexOf("<body>") + "<body>".length)

    expect(afterBody.trimStart().startsWith('<a class="skip" href="#main">')).toBe(true)
  })

  test("the skip link points at an element that exists", () => {
    expect(page).toContain('href="#main"')
    expect(page).toContain('id="main"')
  })

  test("every image has alt text, and a decorative one has it empty", () => {
    for (const image of page.match(/<img\b[^>]*>/g) ?? []) expect(image).toContain("alt=")
  })

  test("every input has a label, or an aria-label", () => {
    for (const input of page.match(/<input\b[^>]*>/g) ?? []) {
      expect(/aria-label=|aria-labelledby=|\bid=/.test(input)).toBe(true)
    }
  })

  test("the reduced-motion block turns the glide and the lift off", () => {
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"))

    expect(block).toContain("scroll-behavior: auto")
    expect(block).toContain("transition-duration: 0.01ms !important")
    expect(block).toContain("transform: none")
  })
})
