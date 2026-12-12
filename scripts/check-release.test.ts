import { describe, expect, test } from "bun:test"
import { audit, namedByFeed, type Release } from "./check-release"

const release: Release = {
  tag_name: "v2.2.8",
  assets: [
    { name: "latest.yml", size: 359 },
    { name: "vintagecode-desktop-win-x64-2.2.8.exe", size: 266157987 },
    { name: "vintagecode-desktop-win-x64-2.2.8.exe.blockmap", size: 278986 },
  ],
}

describe("what a tag holds", () => {
  test("three assets, and nothing to say", () => {
    const result = audit(release)

    expect(result.problems).toEqual([])
    expect(result.found).toHaveLength(3)
  })

  test("a missing blockmap is a problem, not a note", () => {
    const broken = { ...release, assets: release.assets.filter((asset) => !asset.name.endsWith(".blockmap")) }

    expect(audit(broken).problems).toContain("no blockmap asset")
  })

  test("a missing feed is a problem", () => {
    const broken = { ...release, assets: release.assets.filter((asset) => asset.name !== "latest.yml") }

    expect(audit(broken).problems).toContain("no latest.yml asset")
  })

  test("an empty installer is a problem", () => {
    const broken = {
      ...release,
      assets: release.assets.map((asset) => (asset.name.endsWith(".exe") ? { ...asset, size: 0 } : asset)),
    }

    expect(audit(broken).problems).toContain("installer is empty: vintagecode-desktop-win-x64-2.2.8.exe")
  })

  test("the older setup name is accepted, and named as such", () => {
    const old = {
      tag_name: "v2.2.8",
      assets: [
        { name: "latest.yml", size: 359 },
        { name: "VintageCode-Setup-2.2.8-win-x64.exe", size: 266157987 },
        { name: "VintageCode-Setup-2.2.8-win-x64.exe.blockmap", size: 278986 },
      ],
    }
    const result = audit(old)

    expect(result.problems).toEqual([])
    expect(result.notes.join(" ")).toContain("older setup name")
  })

  test("the feed says which file the app asks for", () => {
    const text = "version: 2.2.8\nfiles:\n  - url: vintagecode-desktop-win-x64.exe\npath: vintagecode-desktop-win-x64.exe\n"

    expect(namedByFeed(text)).toBe("vintagecode-desktop-win-x64.exe")
    expect(namedByFeed("version: 1\n")).toBeUndefined()
  })

  test("sizes are compared only when the local build is that version", () => {
    const other = audit(release, { version: "2.3.0", installer: 221804245 })
    const same = audit(release, { version: "2.2.8", installer: 266157987 })
    const differ = audit(release, { version: "2.2.8", installer: 1 })

    expect(other.notes.join(" ")).toContain("size not compared")
    expect(same.notes.join(" ")).toContain("size matches")
    expect(differ.problems.join(" ")).toContain("uploaded 266157987 bytes, local 1")
  })
})
