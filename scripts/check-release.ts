/**
 * What a tag actually holds, read-only, with no token.
 *
 * A release is three files: the installer, its blockmap, and the feed. electron-updater needs the feed and the file the
 * feed names; a person needs the installer. One missing piece is an update that fails on a machine we cannot see, so this
 * asks the public API and says what is there.
 *
 * Run: bun scripts/check-release.ts            (the latest release)
 *      bun scripts/check-release.ts v2.2.8     (a named tag)
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"

export type Asset = { name: string; size: number }
export type Release = { tag_name: string; assets: Asset[] }

/** What a release must hold, given its tag. */
/** The file the feed names, which is the one the updater will ask for. */
export function namedByFeed(feed: string) {
  return /^path: *(\S+)/m.exec(feed)?.[1]
}

export function audit(release: Release, local?: { version: string; installer: number }) {
  const problems: string[] = []
  const tag = release.tag_name

  // Two naming families exist in the wild: `vintagecode-desktop-win-x64-<v>.exe` from now, and the older
  // `VintageCode-Setup-<v>-win-x64.exe`. Both are real builds; what matters is that the feed names the one that is here.
  const installer = release.assets.find((asset) => /^(vintagecode-desktop-win-x64|VintageCode-Setup)-.*\.exe$/.test(asset.name))
  const blockmap = release.assets.find((asset) => asset.name === `${installer?.name}.blockmap`)
  const feed = release.assets.find((asset) => asset.name === "latest.yml")
  const notes: string[] = []

  if (!installer) problems.push("no installer asset")
  else if (installer.size <= 0) problems.push(`installer is empty: ${installer.name}`)
  if (!blockmap) problems.push("no blockmap asset")
  if (!feed) problems.push("no latest.yml asset")
  if (installer) notes.push(`naming: ${installer.name.startsWith("VintageCode-Setup") ? "older setup name" : "desktop name"}`)

  // Sizes are only comparable when the local build is the version this tag holds; anything else is a guess.
  if (local && installer) {
    const wanted = `v${local.version}`

    if (tag !== wanted) notes.push(`size not compared: this tree is ${local.version}, the tag is ${tag}`)
    else if (local.installer !== installer.size) problems.push(`uploaded ${installer.size} bytes, local ${local.installer}`)
    else notes.push(`size matches the local build: ${installer.size} bytes`)
  }

  return { problems, notes, found: release.assets.map((asset) => `${asset.name} ${asset.size}`) }
}

if (import.meta.main) {
  const tag = process.argv[2]
  const url = tag
    ? `https://api.github.com/repos/syace01/vintagecode/releases/tags/${tag}`
    : "https://api.github.com/repos/syace01/vintagecode/releases/latest"

  const response = await fetch(url, { headers: { accept: "application/vnd.github+json" } }).catch((error: unknown) => {
    console.error(`bad ${url}: ${String(error)}`)
    process.exit(1)
  })

  if (!response.ok) {
    console.error(`bad ${url}: status ${response.status}`)
    process.exit(1)
  }

  const release = (await response.json()) as Release

  // The feed names the file the app downloads. If it names something the tag does not hold, the update 404s.
  const feedAsset = (release as Release & { assets: Array<Asset & { browser_download_url?: string }> }).assets.find(
    (asset) => asset.name === "latest.yml",
  )
  const named = feedAsset?.browser_download_url
    ? namedByFeed(await (await fetch(feedAsset.browser_download_url)).text())
    : undefined
  // The app asks the **feed host** for that name, not GitHub, so the name has to resolve there: either a file in the
  // deploy or a rule in `_redirects`. A 404 there is an update that fails on a machine nobody can see.
  const status = named
    ? await fetch(`https://vintagecode-updates.pages.dev/${named}`, { redirect: "manual" }).then(
        (head) => head.status,
        () => 0,
      )
    : 0
  const root = join(import.meta.dir, "..")
  const version = (JSON.parse(readFileSync(join(root, "src/packages/desktop/package.json"), "utf8")) as { version: string })
    .version
  const installer = (() => {
    try {
      return Bun.file(join(root, "src/packages/desktop/dist/vintagecode-desktop-win-x64.exe")).size
    } catch {
      return undefined
    }
  })()

  const result = audit(release, installer ? { version, installer } : undefined)

  if (named) result.notes.push(`the feed names ${named}`)
  if (named && status !== 200 && status !== 302) {
    result.problems.push(`the feed names ${named}, and the feed host answers ${status} for it`)
  }

  for (const line of result.found) console.log(`    ${line}`)
  for (const line of result.notes) console.log(`    ${line}`)

  if (result.problems.length > 0) {
    console.error(`bad ${release.tag_name}`)
    for (const problem of result.problems) console.error(`    ${problem}`)
    process.exit(1)
  }

  console.log(`ok  ${release.tag_name}  ${release.assets.length} asset(s)`)
}
