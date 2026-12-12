import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { definedClasses, unused, usedClasses } from "./check-css"

const SITE = join(import.meta.dir, "..", "site")
const css = readFileSync(join(SITE, "style.css"), "utf8")
const pages = readdirSync(SITE)
  .filter((name) => name.endsWith(".html"))
  .map((name) => readFileSync(join(SITE, name), "utf8"))

describe("reading a stylesheet", () => {
  test("a class is found at the start of a selector and after a comma", () => {
    expect(definedClasses(".a { color: red }\n.b, .c { gap: 1px }")).toEqual(["a", "b", "c"])
  })

  test("an element selector is not a class", () => {
    expect(definedClasses("body { margin: 0 }")).toEqual([])
  })

  test("the classes in a page come from its class attributes", () => {
    expect(usedClasses('<div class="a b"><p class="c"></p></div>')).toEqual(["a", "b", "c"])
  })

  test("a rule for a class no page uses is found", () => {
    expect(unused(".a {}\n.gone {}", ['<div class="a">'])).toEqual(["gone"])
  })
})

describe("the site's own stylesheet", () => {
  test("every class it defines is used by a page", () => {
    expect(unused(css, pages)).toEqual([])
  })

  test("it stays under 12 KB, the size a phone on 3G can read before the page paints", () => {
    expect(statSync(join(SITE, "style.css")).size).toBeLessThan(12 * 1024)
  })

  test("it ships no webfont, so there is nothing to preload", () => {
    expect(css).not.toContain("@font-face")
    expect(css).not.toMatch(/fonts\.googleapis|fonts\.gstatic/)
  })
})
