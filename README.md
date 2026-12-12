# VintageCode

A free desktop coding agent for Windows, macOS and Linux, built on the open-source
[opencode](https://github.com/sst/opencode) engine. Bring your own model provider; the app is
the client, not a seat on someone else's rate limit.

- **Free.** One Work.ink gate mints a free key. No card, no plan, no upgrade screen.
- **Uncensored.** Instruction packs ship with the app and apply to every session.
- **Self-updating.** New builds arrive through the update feed and install on restart.
- **Yours.** Providers, keys and projects stay on your machine.

## Download

Grab the latest installer from
[Releases](https://github.com/syace01/vintagecode/releases/latest). Windows 10/11 x64; macOS and
Linux builds are not published yet.

The publisher is not code-signed yet, so SmartScreen may warn on first run. Verify the SHA-256
shown on the download page before installing.

## Free key

1. Install and open VintageCode. The license screen shows a claim code.
2. Click **Get a free key** and complete one Work.ink gate.
3. The app polls, receives the key, activates, and opens. Nothing to paste.
4. Three devices per key, twelve months. Renewing is another free gate.

## Usage reset

The corner button asks first, then closes the app. A console clears the stored auth identity,
checks whether free usage works on the current address, rotates Cloudflare WARP (or Tor when WARP
is refused), verifies free usage on the new address, and reopens the app there.

### The steps, in order

1. Press **Reset usage** in the corner, use **Ctrl+Alt+R**, or pick **Help → Reset usage…**.
2. Read the confirmation. It names the last reset, the current route, and says that projects and the
   key are not touched. **Cancel** leaves everything as it is.
3. Press **Reset now**. The pill shows **Resetting in 5 s** with an **Undo** link; **Undo** stops it.
4. The app closes and the console runs: it backs up the login, stops the background engine, clears
   the four browser caches, then tries WARP, then Tor, then a direct connection.
5. The app reopens and shows the result once: the new address and the route, or that free usage was
   not restored. **Copy log** puts the run's last 50 lines on the clipboard.

The steps are text only; there are no pictures in this repository.

- The route the reset settles on is saved to `usage-route.json` in the app folder, so a start from
the shortcut keeps it. A route that no longer answers is dropped and the app restarts direct.
- **Why the route is saved at all.** A reset picks a new exit, and the app must keep using it after
  the window closes. The shortcut starts the app without the console's environment, so without this
  file a start from the desktop would go back to the address that had just run out of free usage.
  The file is one line of JSON, it holds no account and no history, and a route that stops answering
  is deleted before the app restarts on a direct connection.
- The next start shows the result once: the new address, or that free usage was not restored.
- Two resets cannot run at once; the second asks you to wait.
- Each run truncates and rewrites `usage-reset.log` in the app's userData folder, so it holds the
  latest reset only.
- A data folder the app cannot write is refused before anything closes, with its own sentence.
- Support can start the app with `--reset` (`VintageCode.exe --reset`) to open the confirmation at
  boot. The flag is read once and taken out of the arguments, so the app that reopens after the reset
  does not ask again.

## License service

`keystore/` is the server behind the key screen: a Cloudflare Worker with a D1 database that sends
the browser to Work.ink, verifies the returned token, mints a free key, and signs the lease the app
checks offline. `keystore/README.md` has the deploy steps, the key pair generator and the Work.ink
link settings.

## Building from source

Requires Bun and Node 20+.

```powershell
bun install
cd src/packages/desktop
bun run script/sync-workspace.ts   # hoisted @opencode copies are real folders here; skip it and the build runs old code
$env:OPENCODE_CHANNEL = "prod"      # without this the app is built with the dev identity
$env:OPENCODE_VERSION = "2.3.0"     # change this to the version you ship; it names the installer and latest.yml
bun run build
bunx electron-builder --win --x64 --publish never --config electron-builder.config.ts
```

These are the same steps `scripts/release/local-release.sh` runs in its step 2, so a build made by
hand and a build made by the release script carry the same name, version and source. That script
also uploads the assets and deploys the feed; use it unless you only need the file.

`bun run build` copies the icons and metainfo, bundles the CLI from `src/packages/cli/dist` (a
`prod` build stops here if that is not built), runs `electron-vite build` and checks the bundles.

The installer lands in `src/packages/desktop/dist/`, named `vintagecode-desktop-win-x64.exe`,
with `latest.yml` beside it.

## Releasing and updates

`push.bat` is the release button:

```powershell
push.bat                     # bump patch, build, write the Pages update feed
push.bat --deploy            # also deploy the feed with wrangler
push.bat --github --repo owner/name   # also publish a GitHub Release (GITHUB_TOKEN)
push.bat --dry-run           # build and stage, deploy nothing
push.bat --no-build          # reuse dist/, rewrite the feed only
```

The app checks the feed at launch and every ten minutes, downloads deltas in the background,
and installs on restart. The feed location is baked in at build time:

- default: `https://vintagecode-updates.pages.dev/` (static, written by `push.ts`)
- `VINTAGECODE_REPO=owner/name` at build time: GitHub Releases instead

`VINTAGECODE_UPDATE_URL` overrides the feed at runtime for local testing.

## Docs

`docs/index.md` is the map. The three a person needs first: `docs/support.md` (a problem, the log path), `docs/glossary.md`
(the words on a screen) and `docs/architecture.md` (the key flow, the tables, the routes).

**Making a release?** Follow `docs/release.md` — ten lines, the two release paths, and the checklist that ends with
"tag only after a green check".

## Tests

One command per package, nothing else to install:

| package | command | what it runs |
| --- | --- | --- |
| desktop | `cd src/packages/desktop && bun test` | the shell, the license gate, the window rules |
| desktop types | `cd src/packages/desktop && bun run typecheck` | the whole workspace, no emit |
| app | `cd src/packages/app && bun run test` | unit tests, then the browser tests (needs the solid conditions and the two preloads, so the script is the command) |
| license service | `cd keystore && bun test` | the worker against a fake D1 and a fake Work.ink |
| repo scripts | `bun test ./scripts` | the release sums, the TLS check, the site headers |

The checks themselves are in `scripts/`, and `scripts/README.md` says what each one answers.

A single file is `bun test ./path/to/file.test.ts` from the same folder. The desktop suite runs on the main
process only: a screen is not opened by a test, so a change to one is checked by running the app.

## Layout

| path | what it is |
| --- | --- |
| `src/packages/desktop` | Electron shell, installer, updater, license gate, usage reset |
| `src/packages/app` | renderer: sessions, composer, settings, jailbreak packs |
| `src/packages/cli` | bundled engine CLI |
| `src/script/push.ts` | release pipeline: build, feed, Pages, GitHub |
| `keystore/` | license service and Work.ink gate (Cloudflare Worker, D1) |
| `site/` | landing page, download, update feed |

## License

The engine is open source under the MIT license. The packaging, licensing, updater and
support layer are ours. There is no `LICENSE` file in this tree yet: the project's own terms are
not settled, and only the owner can choose them.
