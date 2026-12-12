/**
 * A build needs room: the Electron download, the unpacked app and the installer together take a few gigabytes, and a
 * disk that runs out halfway leaves a `dist` that looks built. This asks before the build, not after it.
 *
 * Run: bun scripts/check-disk.ts [min GB]   (default 5)
 */
import { statfsSync } from "node:fs"

export const MIN_FREE_GB = 5

export const GB = 1024 ** 3

/** Enough room for one build, said in the units a person reads. */
export function verdict(freeBytes: number, needed = MIN_FREE_GB) {
  const freeGb = freeBytes / GB

  return {
    freeGb: Math.round(freeGb * 10) / 10,
    ok: freeGb >= needed,
    message: `${(Math.round(freeGb * 10) / 10).toFixed(1)} GB free, ${needed} GB needed`,
  }
}

export function freeBytes(path = process.cwd()) {
  try {
    const stats = statfsSync(path)

    return Number(stats.bavail) * Number(stats.bsize)
  } catch {
    // An unknown answer is not a yes: say nothing and let the build try.
    return Number.POSITIVE_INFINITY
  }
}

if (import.meta.main) {
  const needed = Number(process.argv[2] ?? MIN_FREE_GB)
  const result = verdict(freeBytes(), Number.isFinite(needed) ? needed : MIN_FREE_GB)

  console.log(result.ok ? `ok  ${result.message}` : `bad ${result.message}`)
  if (!result.ok) process.exit(1)
}
