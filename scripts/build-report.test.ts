import { describe, expect, test } from "bun:test"
import { downloads, head, lines } from "./build-report"

describe("the build report", () => {
  test("it names the version, the commit and the toolchain", () => {
    const text = lines({ version: "2.3.0", commit: "abc1234", sizes: [] }).join("\n")

    expect(text).toContain("- Version: 2.3.0")
    expect(text).toContain("- Commit: abc1234")
    expect(text).toContain("bun ")
    expect(text).toContain("electron")
  })

  test("a missing version or commit says unknown, not blank", () => {
    const text = lines({ sizes: [] }).join("\n")

    expect(text).toContain("- Version: unknown")
    expect(text).toContain("- Commit: unknown")
  })

  test("each download is a line with its size", () => {
    const text = lines({ version: "1.0.0", sizes: [{ name: "a.exe", bytes: 1024 * 1024 }] }).join("\n")

    expect(text).toContain("- a.exe: 1.0 MB")
  })

  test("the files it reports are the installers, not the checksums or the blockmap", () => {
    const found = downloads().map((file) => file.name)

    for (const name of found) expect(name).toMatch(/\.(exe|dmg|AppImage|deb)$/)

    // Whatever is in dist now, the filter holds: a `.blockmap` is never a download a person wants.
    expect(found.some((name) => name.endsWith(".blockmap"))).toBe(false)
  })
})

describe("the commit a report names", () => {
  test("a local report reads it from git, not from a CI variable that is not set", () => {
    // It printed `unknown` outside Actions, and this line is what ties a build to a source.
    const saved = process.env.VINTAGECODE_COMMIT

    delete process.env.VINTAGECODE_COMMIT
    expect(head()).toMatch(/^[0-9a-f]{7,40}$/)
    if (saved !== undefined) process.env.VINTAGECODE_COMMIT = saved
  })

  test("a release that sets it keeps its own value", () => {
    process.env.VINTAGECODE_COMMIT = "abc1234"
    expect(head()).toBe("abc1234")
    delete process.env.VINTAGECODE_COMMIT
  })
})
