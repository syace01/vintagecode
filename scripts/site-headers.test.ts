import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * The landing page needs no script: it is text, links and one stylesheet. If that stays true, the page loads and
 * reads correctly with scripts blocked, which is the state a strict policy puts every visitor in.
 */
const HERE = join(import.meta.dir, "..", "site")
const page = (name: string) => readFileSync(join(HERE, name), "utf8")

const PAGES = ["index.html", "updates/index.html"]

describe("the site without scripts", () => {
  for (const name of PAGES) {
    test(`${name} holds no script`, () => {
      const html = page(name)

      expect(html).not.toContain("<script")
      expect(html).not.toMatch(/\son[a-z]+\s*=/i)
      expect(html).not.toContain("javascript:")
    })

    test(`${name} needs no inline style, so style-src 'self' is enough`, () => {
      expect(page(name)).not.toMatch(/\sstyle\s*=/i)
    })
  }

  test("the policy allows no script from any source", () => {
    const headers = page("_headers")
    const policy = headers.split(/\r?\n/).find((line) => line.includes("Content-Security-Policy:"))

    expect(policy).toBeDefined()
    expect(policy!).toContain("script-src 'none'")
    expect(policy!).toContain("default-src 'none'")
    expect(policy!).toContain("frame-ancestors 'none'")
    expect(policy!).not.toContain("unsafe-inline")
    expect(policy!).not.toContain("unsafe-eval")
  })

  test("the policy still lets the stylesheet load, or the page would be unreadable", () => {
    expect(page("_headers")).toContain("style-src 'self'")
  })

  test("the site asks for HTTPS only", () => {
    expect(page("_headers")).toContain("Strict-Transport-Security: max-age=31536000")
  })
})
