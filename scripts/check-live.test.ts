import { describe, expect, test } from "bun:test"
import { compare, describe as say, digest, normalize } from "./check-live"

const page = "<html>\n  <body>hi</body>\n</html>\n"

describe("the live page against this tree", () => {
  test("the same page is the same, whatever the line endings", () => {
    expect(compare(page, page.replace(/\n/g, "\r\n")).same).toBe(true)
  })

  test("a page that changed in this tree reads as different", () => {
    const live = page.replace("hi", "hello")

    expect(compare(page, live).same).toBe(false)
  })

  test("one added byte is enough to tell", () => {
    expect(digest(page)).not.toBe(digest(`${page} `))
  })

  test("the report names both sizes, and does not print the page", () => {
    const text = say(compare(page, page.replace("hi", "hello")))

    expect(text).toContain(`this tree ${Buffer.byteLength(page)} bytes`)
    expect(text).toContain(`live ${Buffer.byteLength(page) + 3} bytes`)
    expect(text).not.toContain("hello")
  })

  test("the report says what was compared when they match", () => {
    expect(say(compare(page, page))).toBe(`same (${Buffer.byteLength(page)} bytes, ${digest(page)})`)
  })

  test("normalize only moves the line endings", () => {
    expect(normalize("a\r\nb")).toBe("a\nb")
  })
})
