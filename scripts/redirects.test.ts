import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { mergeRedirects, redirectsFor } from "../src/script/redirects"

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
    expect(text).toMatch(/^\/latest\.yml\s+\/latest\.yml 200$/m)
  })

  test("a channel's rules carry its prefix, and land in the root file", () => {
    const dev = redirectsFor("2.3.0", "syace01/vintagecode", "/dev")

    expect(dev).toMatch(/^\/dev\/latest\.yml\s+\/dev\/latest\.yml 200$/m)
    expect(dev).toContain("/dev/vintagecode-desktop-win-x64.exe")
    expect(dev).toContain("releases/download/v2.3.0/vintagecode-desktop-win-x64-2.3.0.exe")
  })

  test("merging a dev release keeps the prod rules, and replaces only the dev ones", () => {
    const prod = redirectsFor("2.3.0", "syace01/vintagecode")
    const once = mergeRedirects(prod, "2.4.0-dev.1", "syace01/vintagecode", "/dev")
    const twice = mergeRedirects(once, "2.4.0-dev.2", "syace01/vintagecode", "/dev")

    expect(twice).toContain("/vintagecode-desktop-win-x64.exe")
    expect(twice).toContain("releases/download/v2.3.0/vintagecode-desktop-win-x64-2.3.0.exe")
    expect(twice).toContain("releases/download/v2.4.0-dev.2/")
    expect(twice).not.toContain("2.4.0-dev.1")
    expect(twice.trim().split("\n").filter((line) => line.startsWith("/*"))).toHaveLength(1)
  })

  test("the catch-all is last, so it cannot swallow a rule above it", () => {
    const lines = text.trim().split("\n").filter((line) => line.startsWith("/"))

    expect(lines[lines.length - 1]).toStartWith("/*")
  })

  test("the file says where it came from, so nobody edits it by hand again", () => {
    expect(text.split("\n")[0]).toContain("Edit the script")
  })

  test("the shell release script uploads the asset the redirects name", () => {
    // It builds `$ASSET_BASE-$VERSION.exe`; the base changed once and left `win-x64` on both ends of the name.
    const shell = readFileSync(join(import.meta.dir, "..", "scripts", "release", "local-release.sh"), "utf8")
    const base = shell.match(/^ASSET_BASE="([^"]+)"/m)?.[1]

    expect(base).toBe("vintagecode-desktop-win-x64")
    expect(shell).toContain(`ASSET="$ASSET_BASE-$VERSION.exe"`)
    expect(redirectsFor("1.2.3", "syace01/vintagecode")).toContain(`/${base}-1.2.3.exe`)
  })

  test("the repository is the one it was given", () => {
    expect(redirectsFor("1.0.0", "someone/fork")).toContain("github.com/someone/fork/releases/download/v1.0.0/")
  })
})
