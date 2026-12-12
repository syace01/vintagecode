/**
 * The `_redirects` file the feed host serves.
 *
 * electron-updater asks for `latest.yml`, then downloads the file it names on the feed host. The name in the feed carries
 * the version, and the download page links the bare name, so **both** are bridged here to the asset GitHub holds. It was
 * edited by hand and went stale: after a release it still named the previous tag and an older asset name, so the app would
 * have downloaded an older build than the feed advertised, or a 404.
 *
 * It is written with the feed instead, from the same version, so the two cannot disagree.
 *
 * A channel other than prod lives in a **subfolder** (`/dev/latest.yml`), so its rules carry that prefix — and they must
 * sit in the **root** file, because Pages reads one `_redirects` per deploy and ignores a copy in a subfolder.
 */
import { parseArgs } from "node:util"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const HEADER = "# Written by src/script/push.ts with the feed. Edit the script, not this file."
const CATCH_ALL = "/*                                        https://vintagecode.pages.dev/:splat 302"

/** The rules for one channel. `prefix` is "" for prod and "/dev" for the dev channel. */
export function rulesFor(version: string, repo: string, prefix = "") {
  const asset = `vintagecode-desktop-win-x64-${version}.exe`
  const base = `https://github.com/${repo}/releases/download/v${version}`
  const here = `${prefix}/vintagecode-desktop-win-x64`

  return [
    // What a person clicks on the download page.
    `${here}.exe          ${base}/${asset} 302`,
    `${here}.exe.blockmap ${base}/${asset}.blockmap 302`,
    // What the app asks for: the feed's `path` carries the version, so the bare name alone is not enough.
    `${prefix}/${asset}          ${base}/${asset} 302`,
    `${prefix}/${asset}.blockmap ${base}/${asset}.blockmap 302`,
  ]
}

/** One channel's file, root, catch-all last. */
export function redirectsFor(version: string, repo: string, prefix = "") {
  const feed = prefix === "" ? "/latest.yml" : `${prefix}/latest.yml`

  return [
    HEADER,
    `${feed.padEnd(42)} ${feed} 200`,
    ...rulesFor(version, repo, prefix),
    CATCH_ALL,
    "",
  ].join("\n")
}

/**
 * Put one channel's rules into the root file, replacing only that channel's own rules, so a dev release cannot drop the
 * prod rules and a prod release cannot drop the dev ones.
 */
export function mergeRedirects(existing: string, version: string, repo: string, prefix = "") {
  const mine = `${prefix}/vintagecode-desktop-win-x64`
  const kept = existing
    .split("\n")
    .filter((line) => line.trim().length > 0 && !line.startsWith("/*") && !line.startsWith(mine))

  return [`${HEADER}`, ...kept.filter((line) => line !== HEADER), ...rulesFor(version, repo, prefix), CATCH_ALL, ""].join(
    "\n",
  )
}

// Three scripts can make a release (push.ts, local-release.sh, local-release.ps1). They all write this file here, so
// there is one shape and one naming, and a hand edit cannot survive a release.
if (import.meta.main) {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      version: { type: "string" },
      repo: { type: "string" },
      out: { type: "string" },
      channel: { type: "string" },
      root: { type: "string" },
    },
  })

  if (!values.version || !values.out) {
    console.error(
      "usage: bun run src/script/redirects.ts --version 2.3.0 --out site/updates [--repo owner/name] [--channel dev] [--root site/updates]",
    )
    process.exit(2)
  }

  const repo = values.repo ?? "syace01/vintagecode"
  const prefix = values.channel && values.channel !== "prod" ? `/${values.channel}` : ""
  const file = join(values.out, "_redirects")

  writeFileSync(file, redirectsFor(values.version, repo, prefix))
  console.log(`redirects written: ${file}`)

  // A channel's copy above is for the folder; the deploy reads the root one.
  if (values.root && prefix !== "") {
    const root = join(values.root, "_redirects")
    const existing = (() => {
      try {
        return readFileSync(root, "utf8")
      } catch {
        return ""
      }
    })()

    writeFileSync(root, mergeRedirects(existing, values.version, repo, prefix))
    console.log(`redirects merged into: ${root}`)
  }
}
