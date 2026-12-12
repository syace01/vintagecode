import { describe, expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { requests, writesCookie } from "./check-privacy"

const SITE = join(import.meta.dir, "..", "site")
const page = readFileSync(join(SITE, "index.html"), "utf8")
const css = readFileSync(join(SITE, "style.css"), "utf8")
const pages = readdirSync(SITE).filter((name) => name.endsWith(".html"))

describe("what a page asks for", () => {
  test("a stylesheet on the same host is not a third party", () => {
    expect(requests('<link rel="stylesheet" href="style.css">', "")).toEqual([
      { tag: "link", url: "style.css", thirdParty: false },
    ])
  })

  test("a script from another host is a third party", () => {
    const found = requests('<script src="https://cdn.example.com/x.js"></script>', "")

    expect(found).toHaveLength(1)
    expect(found[0]!.thirdParty).toBe(true)
  })

  test("a font in the stylesheet is a request", () => {
    expect(requests("", 'body { background: url("grain.png") }')).toEqual([
      { tag: "css url", url: "grain.png", thirdParty: false },
    ])
  })

  test("an anchor is a click, not a request", () => {
    expect(requests('<a href="https://github.com/syace01/vintagecode">GitHub</a>', "")).toEqual([])
  })

  test("a cookie write is seen in either form", () => {
    expect(writesCookie("document.cookie = 'a=1'")).toBe(true)
    expect(writesCookie("Set-Cookie: a=1")).toBe(true)
    expect(writesCookie("<p>no cookie here</p>")).toBe(false)
  })
})

describe("this repository's site", () => {
  test("it loads nothing from another host", () => {
    expect(requests(page, css).filter((item) => item.thirdParty)).toEqual([])
  })

  test("it sets no cookie and ships no script", () => {
    expect(writesCookie(page)).toBe(false)
    expect(/<script\b/i.test(page)).toBe(false)
  })

  test("it has no image, so it has no tracking pixel", () => {
    expect(/<img\b/i.test(page)).toBe(false)
  })

  // The favicon is the one other file a page may fetch. It is on the same host, it is in the repository, and a page
  // without one asks the browser for /favicon.ico instead, which is a request we cannot see here.
  test("each page requests only its own stylesheet and its own icon", () => {
    for (const name of pages) {
      const html = readFileSync(join(SITE, name), "utf8")

      expect({ page: name, urls: requests(html, css).map((item) => item.url) }).toEqual({
        page: name,
        urls: ["favicon.svg", "style.css"],
      })
    }
  })
})
