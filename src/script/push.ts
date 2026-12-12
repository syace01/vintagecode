// VintageCode release push.
//
// Builds the Windows installer, writes the static update feed, and optionally deploys it.
// This is the whole update pipeline: an installed app checks <feed>/latest.yml on start and
// every ten minutes, downloads when it sees a newer version, and installs on restart. Nobody
// re-downloads the installer by hand.
//
// Feed layout (matches electron-builder.config.ts publish URLs):
//   site/updates/latest.yml                  prod
//   site/updates/dev/latest.yml              dev
//   site/updates/beta/latest.yml             beta
//
// Usage:
//   push.bat                     bump patch, build, write feed
//   push.bat --version 2.3.0     publish a specific version
//   push.bat --no-build          reuse dist/, write feed only
//   push.bat --dry-run           build and write feed, never deploy
//   push.bat --channel beta      write the beta channel feed
//   push.bat --deploy            also run `wrangler pages deploy`
//   push.bat --out DIR           feed root (default: the site repo's site/updates)
//
// Env: VINTAGECODE_UPDATE_URL overrides the feed at runtime for local tests;
//      CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID authenticate wrangler.

import { parseArgs } from "node:util"
import { mergeRedirects, redirectsFor } from "./redirects"
import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"

const scriptDir = import.meta.dir
const src = resolve(scriptDir, "..")
const desktop = join(src, "packages", "desktop")
const dist = join(desktop, "dist")

const PUBLIC_FEED = "https://vintagecode-updates.pages.dev"
const PROJECT = "vintagecode-updates"
const INSTALLER = "vintagecode-desktop-win-x64.exe"

const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: {
    version: { type: "string" },
    "no-build": { type: "boolean", default: false },
    "dry-run": { type: "boolean", default: false },
    deploy: { type: "boolean", default: false },
    github: { type: "boolean", default: false },
    repo: { type: "string" },
    out: { type: "string" },
    channel: { type: "string", default: "prod" },
    help: { type: "boolean", short: "h", default: false },
  },
  strict: true,
  allowPositionals: false,
})

if (values.help) {
  console.log(await readFile(import.meta.path, "utf8").then((text) => text.split("\n").slice(0, 30).join("\n")))
  process.exit(0)
}

const channel = values.channel ?? "prod"

if (channel !== "prod" && channel !== "dev" && channel !== "beta") {
  fail(`unknown channel "${channel}" (prod, dev or beta)`)
}

const packagePath = join(desktop, "package.json")
const pkg = JSON.parse(await readFile(packagePath, "utf8")) as { version: string }
const current = pkg.version
// A rebuild moves the patch forward; --no-build republishes the version the dist was built as.
const version = values.version ?? (values["no-build"] ? current : nextPatch(current))

if (!/^\d+\.\d+\.\d+$/.test(version)) {
  fail(`"${version}" is not a plain x.y.z version`)
}

if (!values["no-build"] && version === current) {
  fail(`version ${version} is already the one in packages/desktop/package.json; pass --version to publish it again`)
}

const out = resolve(values.out ?? (await defaultOut()))

say(`VintageCode ${current} -> ${version} (${channel})`)
say(`feed: ${out}`)

if (!values["no-build"]) {
  pkg.version = version
  await writeFile(packagePath, `${JSON.stringify(pkg, null, 2)}\n`)

  await run("sync workspace", ["bun", "run", "script/sync-workspace.ts"], desktop)
  await run("electron-vite build", ["bunx", "electron-vite", "build"], desktop)
  await run(
    "electron-builder",
    ["bunx", "electron-builder", "--win", "nsis", "--x64", "--publish", "never", "--config", "electron-builder.config.ts"],
    desktop,
  )
}

const installer = join(dist, INSTALLER)
const blockmap = `${installer}.blockmap`

if (!(await exists(installer))) {
  fail(`no installer at ${installer}; run without --no-build first`)
}

const bytes = await readFile(installer)
const sha512 = new Bun.CryptoHasher("sha512").update(bytes).digest("base64")
const size = (await stat(installer)).size
const versioned = INSTALLER.replace(".exe", `-${version}.exe`)
const channelDir = channel === "prod" ? out : join(out, channel)

await mkdir(channelDir, { recursive: true })

// Drop the previous installer for this channel so the folder never grows into a pile of
// old builds that a directory listing would serve forever.
for (const entry of await readdir(channelDir)) {
  if (/^vintagecode-desktop-win-x64-\d+\.\d+\.\d+\.exe(\.blockmap)?$/.test(entry) && !entry.startsWith(versioned)) {
    await rm(join(channelDir, entry), { force: true })
  }
}

// The installer is **not** copied into the feed folder: Cloudflare Pages rejects any asset over 25 MiB and one such file
// stops the whole deploy, while this installer is 211 MB. The feed's `path` redirects to the asset on the GitHub release
// instead (see redirects.ts). The blockmap is small, so it stays local.
if (await exists(blockmap)) {
  await cp(blockmap, join(channelDir, `${versioned}.blockmap`))
}

// Relative file URLs resolve against the feed base, so the same latest.yml works on the
// public host, a staging host, and a local static server.
const yml = [
  `version: ${version}`,
  "files:",
  `  - url: ${versioned}`,
  `    sha512: ${sha512}`,
  `    size: ${size}`,
  `path: ${versioned}`,
  `sha512: ${sha512}`,
  `releaseDate: '${new Date().toISOString()}'`,
  "",
].join("\n")

const feedFile = join(channelDir, "latest.yml")
await writeFile(feedFile, yml)

// The download redirect is written from the same version, so the app can never fetch an older build than the feed says.
const repo = values.repo ?? "syace01/vintagecode"
const prefix = channel === "prod" ? "" : `/${channel}`

await writeFile(join(channelDir, "_redirects"), redirectsFor(version, repo, prefix))

// Pages reads one `_redirects` per deploy, at the root, and ignores a copy in a subfolder. A channel's rules go into the
// root file as well, merged, so a dev release neither loses the prod rules nor leaves its own download without a rule.
if (prefix !== "") {
  const rootFile = join(out, "_redirects")
  const existing = await readFile(rootFile, "utf8").catch(() => "")

  await writeFile(rootFile, mergeRedirects(existing, version, repo, prefix))
}

// The versioned copy is what the feed points at; keep the copy the download page links to
// beside it so site/downloads and updates/ never drift apart.
const downloads = join(out, "..", "downloads")
if (await exists(downloads)) {
  await cp(installer, join(downloads, INSTALLER))
  say(`download page copy refreshed: ${join(downloads, INSTALLER)}`)
}

say(`feed written: ${feedFile}`)
say(`  installer ${versioned}  ${mb(size)} MB`)
say(`  sha512 ${sha512.slice(0, 24)}...`)

// Before anything leaves this machine: the build writes files git never sees, so the packed app is scanned too.
const packedApp = join(dist, "win-unpacked", "resources", "app.asar")

if (await exists(packedApp))
  await run("packed app scan", ["bun", join(src, "..", "scripts", "check-secrets.ts"), "--packed"], src)

if (values["dry-run"]) {
  say("dry run: nothing deployed")
  say(`pages: bunx wrangler pages deploy "${out}" --project-name ${PROJECT} --branch main`)
  say(`github: bun run script/push.ts --no-build --github --repo owner/name  (needs GITHUB_TOKEN)`)
  process.exit(0)
}

if (values.github) {
  await publishGithub()
} else {
  say(`github: add --github --repo owner/name to publish a release too (needs GITHUB_TOKEN)`)
}

if (values.deploy) {
  await run("wrangler deploy", [
    "bunx",
    "wrangler",
    "pages",
    "deploy",
    out,
    "--project-name",
    PROJECT,
    "--branch",
    "main",
    "--commit-dirty=true",
  ], desktop)

  const url = channel === "prod" ? `${PUBLIC_FEED}/latest.yml` : `${PUBLIC_FEED}/${channel}/latest.yml`
  const response = await fetch(url, { headers: { "cache-control": "no-cache" } }).catch(() => undefined)
  const live = response?.ok ? await response.text().catch(() => "") : ""

  if (live.includes(`version: ${version}`)) {
    say(`live: ${url} reports ${version}`)
  } else {
    say(`deployed, but ${url} does not report ${version} yet; Pages can take a minute to propagate`)
  }
} else {
  say(`pages: bunx wrangler pages deploy "${out}" --project-name ${PROJECT} --branch main`)
}

say("done")

function fail(message: string): never {
  console.error(`push: ${message}`)
  process.exit(1)
}

function say(message: string) {
  console.log(`push: ${message}`)
}

function mb(value: number) {
  return (value / 1024 / 1024).toFixed(1)
}

function nextPatch(version: string) {
  const parts = version.split(".").map(Number)

  return `${parts[0]}.${parts[1]}.${parts[2] + 1}`
}

async function exists(path: string) {
  return stat(path).then(
    () => true,
    () => false,
  )
}

async function defaultOut() {
  // The download page, its downloads folder and the update feed live in the site checkout.
  // A machine without it still gets a usable feed inside dist.
  for (const base of [resolve(src, ".."), resolve(src, "../.."), resolve(src, "../../..")]) {
    for (const name of ["new version of opencode", "vintagecode-site", "site"]) {
      const candidate = join(base, name, "site", "updates")

      if (await exists(dirname(candidate))) return candidate
    }
  }

  return join(dist, "feed")
}

async function run(label: string, command: string[], cwd: string) {
  say(label)

  const env = {
    ...process.env,
    PATH: `${join(src, "node_modules", ".bin")};${process.env.PATH ?? ""}`,
    OPENCODE_CHANNEL: channel,
    OPENCODE_VERSION: version,
  }

  const child = Bun.spawn(command, { cwd, env, stdout: "inherit", stderr: "inherit" })
  const code = await child.exited

  if (code !== 0) fail(`${label} failed with exit ${code}`)
}

// ------------------------------------------------------------------ github
//
// Publishes the same installer and feed metadata as a GitHub Release. With
// VINTAGECODE_REPO set at build time the app reads updates straight from the release assets
// (electron-updater's github provider); without it the release is a mirror and the Pages feed
// stays the source of truth. Public repo required for tokenless update checks.

async function publishGithub() {
  const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN ?? ""
  const slug = values.repo ?? process.env.VINTAGECODE_REPO ?? ""

  if (!token) {
    fail("--github needs GITHUB_TOKEN (fine-grained PAT with Contents: read and write)")
  }

  if (!/^[\w.-]+\/[\w.-]+$/.test(slug)) {
    fail('pass --repo owner/name (or set VINTAGECODE_REPO) so the release has somewhere to land')
  }

  const [owner, name] = slug.split("/")
  const tag = channel === "prod" ? `v${version}` : `v${version}-${channel}`
  const api = `https://api.github.com/repos/${owner}/${name}`
  const headers = {
    authorization: `Bearer ${token}`,
    accept: "application/vnd.github+json",
    "user-agent": "vintagecode-push",
    "x-github-api-version": "2022-11-28",
  }

  const release = await githubJson(`${api}/releases`, {
    method: "POST",
    headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({
      tag_name: tag,
      name: `VintageCode ${version}${channel === "prod" ? "" : ` ${channel}`}`,
      body: [
        `Windows x64 installer for VintageCode ${version}.`,
        "",
        "Installed copies of VintageCode pick this up automatically; no reinstall needed.",
      ].join("\n"),
      prerelease: channel !== "prod",
      draft: false,
    }),
  }).catch(async (error) => {
    // Tag already exists: reuse that release instead of failing the push.
    if (!String(error).includes("422")) throw error
    say(`release ${tag} already exists; uploading assets to it`)
    return githubJson(`${api}/releases/tags/${tag}`, { headers })
  })

  const assets: Array<[string, string]> = [[versioned, join(dist, INSTALLER)]]

  if (await exists(blockmap)) assets.push([`${versioned}.blockmap`, blockmap])

  // The portable build layout (run.bat + update.ts) pulls the engine from the release; keep
  // the branded CLI beside the installer so it never needs another feed.
  const cliBinary = join(src, "packages", "cli", "dist", "cli-windows-x64-baseline", "bin", "opencode.exe")

  if (await exists(cliBinary)) {
    const cliMarker = join(dist, "vintagecode-cli.version")
    await writeFile(cliMarker, `${version}\n`)
    assets.push(["vintagecode-cli-win-x64.exe", cliBinary])
    assets.push(["vintagecode-cli.version", cliMarker])
  }

  // electron-updater looks for latest.yml (prod) or <channel>.yml (dev/beta) among the assets.
  assets.push(["latest.yml", feedFile])

  if (channel !== "prod") assets.push([`${channel}.yml`, feedFile])

  const existing = await githubJson(`${api}/releases/${release.id}/assets`, { headers })

  for (const [assetName, path] of assets) {
    // Re-uploads need the old asset gone first; GitHub rejects duplicate names.
    const stale = (existing as Array<{ id: number; name: string }>).find((asset) => asset.name === assetName)

    if (stale) {
      await fetch(`${api}/releases/assets/${stale.id}`, { method: "DELETE", headers })
    }

    say(`uploading ${assetName}`)

    const uploaded = await fetch(
      `https://uploads.github.com/repos/${owner}/${name}/releases/${release.id}/assets?name=${encodeURIComponent(assetName)}`,
      {
        method: "POST",
        headers: { ...headers, "content-type": "application/octet-stream" },
        body: await readFile(path),
      },
    )

    if (!uploaded.ok) fail(`upload of ${assetName} failed: ${uploaded.status} ${await uploaded.text()}`)
  }

  const url = `https://github.com/${owner}/${name}/releases/tag/${tag}`
  say(`release live: ${url}`)

  if (new Set(["dev", "beta"]).has(channel)) {
    say("note: dev/beta releases are marked prerelease; allowPrerelease is off in the shipped app")
  }
}

async function githubJson(url: string, init: RequestInit): Promise<{ id: number }> {
  const response = await fetch(url, init)

  if (!response.ok) throw new Error(`${url} -> ${response.status} ${await response.text()}`)

  return (await response.json()) as { id: number }
}
