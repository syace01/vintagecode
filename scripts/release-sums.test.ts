import { afterAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { parse, sums, verify } from "./release-sums"

const dir = mkdtempSync(join(tmpdir(), "vc-sums-"))

afterAll(() => rmSync(dir, { recursive: true, force: true }))

function put(name: string, body: string) {
  writeFileSync(join(dir, name), body)
}

describe("release checksums", () => {
  test("only the files a release carries are summed, and the order is stable", () => {
    put("vintagecode-desktop-win-x64.exe", "installer")
    put("VintageCode-1.0.0-mac-arm64.dmg", "disk image")
    put("notes.txt", "not a release file")

    const text = sums(dir)

    expect(text).toContain("vintagecode-desktop-win-x64.exe")
    expect(text).toContain("VintageCode-1.0.0-mac-arm64.dmg")
    expect(text).not.toContain("notes.txt")
    expect(sums(dir)).toBe(text)
  })

  test("a line is the sha256sum shape: 64 hex, two spaces, the name", () => {
    const [line] = parse(sums(dir))

    expect(line!.sum).toMatch(/^[a-f0-9]{64}$/)
    expect(sums(dir).split("\n")[0]).toStartWith(`${line!.sum}  `)
  })

  test("an unchanged file matches its published sum", () => {
    expect(verify(dir, sums(dir))).toEqual({ missing: [], changed: [], checked: 2 })
  })

  test("one changed byte is caught", () => {
    const text = sums(dir)
    put("vintagecode-desktop-win-x64.exe", "installeR")

    expect(verify(dir, text).changed).toEqual(["vintagecode-desktop-win-x64.exe"])
  })

  test("a file the list names but the folder does not hold is missing, not changed", () => {
    const text = `${sums(dir)}\n${"0".repeat(64)}  never-built.exe`

    expect(verify(dir, text).missing).toEqual(["never-built.exe"])
  })

  test("a line that is not a sum is skipped, and a list with no sum checks nothing", () => {
    expect(parse("# a comment\nnot a sum\n")).toEqual([])
    expect(verify(dir, "# nothing here\n").checked).toBe(0)
  })

  test("the star form sha256sum writes in binary mode is read too", () => {
    const sum = parse(sums(dir))[0]!

    expect(parse(`${sum.sum} *${sum.name}`)).toEqual([{ sum: sum.sum, name: sum.name }])
  })
})
