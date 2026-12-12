import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { getConfig } from "../src/packages/desktop/electron-builder.config"

/**
 * An upgrade has to land where the last copy lives. Three things decide that, and none of them should follow the version:
 * the install is per user with one click, the product name carries no version, and the installer script remembers the
 * folder it used.
 */
const root = join(import.meta.dir, "..")
const nsh = readFileSync(join(root, "src/packages/desktop/resources/windows/installer.nsh"), "utf8")

process.env.OPENCODE_CHANNEL = "prod"
const config = getConfig()

describe("where the app installs", () => {
  test("per user, one click, so no administrator password and no machine-wide folder", () => {
    expect(config.nsis?.perMachine).toBe(false)
    expect(config.nsis?.oneClick).toBe(true)
  })

  test("the product name carries no version, so the folder does not move with a release", () => {
    expect(config.productName).toBe("VintageCode")
    expect(config.productName).not.toMatch(/\d+\.\d+\.\d+/)
  })

  test("the installer script remembers the folder it used, so an upgrade lands there", () => {
    expect(nsh).toContain("sharedInstallDir")
    expect(nsh).toContain("StrCpy $sharedInstallDir $INSTDIR")
  })

  test("the custom script the config points at is the one in this tree", () => {
    expect(existsSync(String(config.nsis?.include))).toBe(true)
    expect(String(config.nsis?.include)).toContain("installer.nsh")
  })

  test("the channel changes the name and the id, never the shape of the path", () => {
    process.env.OPENCODE_CHANNEL = "beta"
    const beta = getConfig()

    process.env.OPENCODE_CHANNEL = "prod"

    expect(beta.nsis?.perMachine).toBe(false)
    expect(beta.productName).toBe("VintageCode Beta")
    expect(beta.appId).not.toBe(config.appId)
  })
})
