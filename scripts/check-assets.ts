/**
 * The pictures a release needs, before a 20-minute build finds them missing.
 *
 * electron-builder takes the icon path as a string. A wrong path is not a type error: it is a build that fails at the end,
 * or worse, an installer with the default Electron icon. This reads the config, follows every icon path and checks that
 * the Windows icon actually holds a 256 px image, which is the size Explorer and the Start menu ask for.
 *
 * Run: bun scripts/check-assets.ts
 */
import { existsSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..")
const DESKTOP = join(ROOT, "src", "packages", "desktop")
const CONFIG = join(DESKTOP, "electron-builder.config.ts")

/** An ICO holds one entry per size: a width byte of 0 means 256. */
export function icoSizes(bytes: Uint8Array) {
  if (bytes.length < 6 || bytes[0] !== 0 || bytes[1] !== 0 || bytes[2] !== 1 || bytes[3] !== 0) return []

  const count = bytes[4]! | (bytes[5]! << 8)
  const sizes: number[] = []

  for (let i = 0; i < count; i++) {
    const at = 6 + i * 16

    if (at >= bytes.length) break

    const width = bytes[at] === 0 ? 256 : bytes[at]!
    sizes.push(width)
  }

  return sizes
}

/** Every icon path the config names, as written there. */
export function iconPaths(config: string) {
  return [...config.matchAll(/(?:icon|iconPath|installerIcon|installerHeaderIcon):\s*[`"']([^`"']+)[`"']/g)].map(
    (match) => match[1]!,
  )
}

if (import.meta.main) {
  const config = readFileSync(CONFIG, "utf8")
  const paths = [...new Set(iconPaths(config))]
  let bad = 0

  for (const path of paths) {
    const full = join(DESKTOP, path)

    if (!existsSync(full)) {
      console.error(`missing ${path}`)
      bad++
      continue
    }

    const stat = statSync(full)

    if (path.endsWith(".ico")) {
      const sizes = icoSizes(readFileSync(full))

      if (!sizes.includes(256)) {
        console.error(`${path} has no 256 px image (sizes: ${sizes.join(", ") || "none"})`)
        bad++
        continue
      }

      console.log(`ok ${path} — ${sizes.join(", ")} px, ${(stat.size / 1024).toFixed(0)} KB`)
      continue
    }

    console.log(`ok ${path} — ${(stat.size / 1024).toFixed(0)} KB`)
  }

  if (bad > 0) {
    console.error(`\n${bad} icon problem(s). An installer built now would carry the wrong icon or fail late.`)
    process.exit(1)
  }

  console.log(`\n${paths.length} icon path(s) present.`)
}
