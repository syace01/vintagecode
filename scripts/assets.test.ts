import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { icoSizes, iconPaths } from "./check-assets"

const ROOT = join(import.meta.dir, "..")
const ICON = join(ROOT, "src", "packages", "desktop", "resources", "icons", "icon.ico")
const CONFIG = readFileSync(join(ROOT, "src", "packages", "desktop", "electron-builder.config.ts"), "utf8")

/** A minimal ICO header with the given sizes, to test the reader without the real file. */
function ico(sizes: number[]) {
  const bytes = new Uint8Array(6 + sizes.length * 16)

  bytes[2] = 1
  bytes[4] = sizes.length & 0xff
  bytes[5] = sizes.length >> 8

  sizes.forEach((size, i) => {
    bytes[6 + i * 16] = size === 256 ? 0 : size
  })

  return bytes
}

describe("reading an ICO", () => {
  test("the width byte of zero means 256, not zero", () => {
    expect(icoSizes(ico([16, 32, 256]))).toEqual([16, 32, 256])
  })

  test("a file that is not an ICO answers nothing, not a crash", () => {
    expect(icoSizes(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toEqual([])
    expect(icoSizes(new Uint8Array([]))).toEqual([])
  })

  test("a header that promises more entries than it holds stops at the end", () => {
    const bytes = ico([16])

    bytes[4] = 200

    expect(icoSizes(bytes)).toEqual([16])
  })
})

describe("the icons a release needs", () => {
  test("every icon path in the config is found", () => {
    const paths = iconPaths(CONFIG)

    expect(paths).toContain("resources/icons/icon.ico")
    expect(paths).toContain("resources/icons/icon.icns")
  })

  test("the Windows icon carries a 256 px image, the size Explorer asks for", () => {
    const sizes = icoSizes(readFileSync(ICON))

    expect(sizes).toContain(256)
    expect(sizes.length).toBeGreaterThan(3)
  })
})
