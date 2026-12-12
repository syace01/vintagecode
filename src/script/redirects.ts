/**
 * The `_redirects` file the feed host serves.
 *
 * electron-updater asks for `latest.yml`, then downloads the file it names on the feed host. The name in the feed carries
 * the version, and the download page links the bare name, so **both** are bridged here to the asset GitHub holds. It was
 * edited by hand and went stale: after a release it still named the previous tag and an older asset name, so the app would
 * have downloaded an older build than the feed advertised, or a 404.
 *
 * It is written with the feed instead, from the same version, so the two cannot disagree.
 */
import { parseArgs } from "node:util"
import { writeFileSync } from "node:fs"
import { join } from "node:path"

export function redirectsFor(version: string, repo: string) {
  const asset = `vintagecode-desktop-win-x64-${version}.exe`
  const base = `https://github.com/${repo}/releases/download/v${version}`

  return [
    "# Written by src/script/push.ts with the feed. Edit the script, not this file.",
    "/latest.yml                               /latest.yml 200",
    // What a person clicks on the download page.
    `/vintagecode-desktop-win-x64.exe          ${base}/${asset} 302`,
    `/vintagecode-desktop-win-x64.exe.blockmap ${base}/${asset}.blockmap 302`,
    // What the app asks for: the feed's `path` carries the version, so the bare name alone is not enough.
    `/${asset}          ${base}/${asset} 302`,
    `/${asset}.blockmap ${base}/${asset}.blockmap 302`,
    "/*                                        https://vintagecode.pages.dev/:splat 302",
    "",
  ].join("\n")
}

// Three scripts can make a release (push.ts, local-release.sh, local-release.ps1). They all write this file here, so
// there is one shape and one naming, and a hand edit cannot survive a release.
if (import.meta.main) {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: { version: { type: "string" }, repo: { type: "string" }, out: { type: "string" } },
  })

  if (!values.version || !values.out) {
    console.error("usage: bun run src/script/redirects.ts --version 2.3.0 --out site/updates [--repo owner/name]")
    process.exit(2)
  }

  const file = join(values.out, "_redirects")

  writeFileSync(file, redirectsFor(values.version, values.repo ?? "syace01/vintagecode"))
  console.log(`redirects written: ${file}`)
}
