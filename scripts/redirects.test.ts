import { describe, expect, test } from "bun:test"
import { redirectsFor } from "../src/script/redirects"

const text = redirectsFor("2.3.0", "syace01/vintagecode")

describe("the feed host's redirects", () => {
  test("the download name in the feed resolves to the asset GitHub holds", () => {
    expect(text).toContain(
      "/vintagecode-desktop-win-x64.exe          https://github.com/syace01/vintagecode/releases/download/v2.3.0/vintagecode-desktop-win-x64-2.3.0.exe 302",
    )
  })

  test("the blockmap goes with it, to the same tag and the same version", () => {
    expect(text).toContain("releases/download/v2.3.0/vintagecode-desktop-win-x64-2.3.0.exe.blockmap 302")
  })

  test("every line names the one version it was written for", () => {
    const tags = [...text.matchAll(/releases\/download\/(v[\d.]+)\//g)].map((match) => match[1])

    expect(tags).toEqual(["v2.3.0", "v2.3.0", "v2.3.0", "v2.3.0"])
  })

  test("the path in the feed resolves too, because the app asks for the versioned name", () => {
    // Without this rule the app's own request falls through to the catch-all and gets a 404 from the landing page.
    expect(text).toContain(
      "/vintagecode-desktop-win-x64-2.3.0.exe          https://github.com/syace01/vintagecode/releases/download/v2.3.0/vintagecode-desktop-win-x64-2.3.0.exe 302",
    )
    expect(text).toContain("releases/download/v2.3.0/vintagecode-desktop-win-x64-2.3.0.exe.blockmap 302")
  })

  test("the feed itself is served, not redirected", () => {
    expect(text).toContain("/latest.yml                               /latest.yml 200")
  })

  test("the catch-all is last, so it cannot swallow a rule above it", () => {
    const lines = text.trim().split("\n").filter((line) => line.startsWith("/"))

    expect(lines[lines.length - 1]).toStartWith("/*")
  })

  test("the file says where it came from, so nobody edits it by hand again", () => {
    expect(text.split("\n")[0]).toContain("Edit the script")
  })

  test("the repository is the one it was given", () => {
    expect(redirectsFor("1.0.0", "someone/fork")).toContain("github.com/someone/fork/releases/download/v1.0.0/")
  })
})
