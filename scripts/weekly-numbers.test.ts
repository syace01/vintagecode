import { describe, expect, test } from "bun:test"
import { downloadsOnly, note, type Release } from "./weekly-numbers"

const release: Release = {
  tag_name: "v2.2.8",
  assets: [
    { name: "latest.yml", download_count: 6 },
    { name: "vintagecode-desktop-win-x64-2.2.8.exe", download_count: 43 },
    { name: "vintagecode-desktop-win-x64-2.2.8.exe.blockmap", download_count: 1 },
    { name: "portfolio.yml", download_count: 2 },
  ],
}

describe("the weekly download line", () => {
  test("the feed and the blockmap are not downloads a person makes", () => {
    expect(downloadsOnly(release)).toEqual([{ name: "vintagecode-desktop-win-x64-2.2.8.exe", downloads: 43 }])
  })

  test("the total counts the installer, and names the tag it came from", () => {
    const text = note(release, new Date("2026-12-12T09:00:00Z"))

    expect(text[0]).toBe("Week of 2026-12-12")
    expect(text[1]).toBe("Downloads       : 43  (v2.2.8, the newest release)")
    expect(text[2]).toContain("vintagecode-desktop-win-x64-2.2.8.exe: 43")
  })

  test("the three numbers that need a database say where they come from", () => {
    const text = note(release).join("\n")

    expect(text).toContain("Keys issued     : from the Work.ink dashboard")
    expect(text).toContain("Leases active   : from D1")
    expect(text).toContain("Seats used      : from D1")
  })

  test("the six numbers, and one indented line for the asset they came from", () => {
    const lines = note(release)
    const labelled = lines.filter((line) => /^(Week of|Downloads|Keys issued|Leases active|Seats used|Cost|One thing fixed)/.test(line))

    expect(labelled).toHaveLength(7)
    expect(lines.filter((line) => line.startsWith(" "))).toHaveLength(1)
  })
})
