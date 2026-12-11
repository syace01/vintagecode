import { accessSync, constants, statSync } from "node:fs"

/**
 * True when the app can write its own files in `dir`. A reset that cannot write its lock, progress and
 * report would close the app and come back with nothing to show, so the press is refused first and the
 * reason is named.
 */
export function writable(dir: string) {
  try {
    if (!statSync(dir).isDirectory()) return false

    accessSync(dir, constants.W_OK)

    return true
  } catch {
    return false
  }
}
