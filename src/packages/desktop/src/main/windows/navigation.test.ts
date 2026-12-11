import { describe, expect, test } from "bun:test"
import { wireNavigationPolicy } from "./security"

/**
 * The window must stay on the app's own pages. A link to the web opens in the system browser instead, and a
 * page that tries to navigate the window there is stopped.
 */
function fakeWindow() {
  let openHandler: ((details: { url: string }) => { action: string }) | undefined
  let navigate: ((event: { preventDefault(): void }, url: string) => void) | undefined

  const webContents = {
    setWindowOpenHandler(handler: (details: { url: string }) => { action: string }) {
      openHandler = handler
    },
    on(event: string, handler: (event: { preventDefault(): void }, url: string) => void) {
      if (event === "will-navigate") navigate = handler
    },
  }

  return {
    win: { webContents } as never,
    open: (url: string) => openHandler?.({ url }),
    go: (url: string) => {
      let prevented = false
      navigate?.({ preventDefault: () => (prevented = true) }, url)

      return prevented
    },
  }
}

describe("navigation policy", () => {
  test("a web link opens outside and the window does not follow it", () => {
    const fake = fakeWindow()
    const opened: string[] = []
    wireNavigationPolicy(fake.win, (url) => opened.push(url))

    expect(fake.open("https://example.com/page")).toEqual({ action: "deny" })
    expect(opened).toEqual(["https://example.com/page"])
  })

  test("a navigation away from the app is stopped and opened outside", () => {
    const fake = fakeWindow()
    const opened: string[] = []
    wireNavigationPolicy(fake.win, (url) => opened.push(url))

    expect(fake.go("https://example.com/elsewhere")).toBe(true)
    expect(opened).toEqual(["https://example.com/elsewhere"])
  })

  test("a link to the app's own page is left alone and opens nothing", () => {
    const fake = fakeWindow()
    const opened: string[] = []
    wireNavigationPolicy(fake.win, (url) => opened.push(url))

    expect(fake.go("oc://renderer/index.html")).toBe(false)
    expect(fake.open("oc://renderer/index.html")).toEqual({ action: "deny" })
    expect(opened).toEqual([])
  })
})
