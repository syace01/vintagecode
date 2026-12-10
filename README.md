# VintageCode

A free desktop coding agent for Windows, macOS and Linux, built on the open-source
[opencode](https://github.com/sst/opencode) engine. Bring your own model provider; the app is
the client, not a seat on someone else's rate limit.

- **Free.** One Work.ink gate mints a free key. No card, no plan, no upgrade screen.
- **Uncensored.** Instruction packs ship with the app and apply to every session.
- **Self-updating.** New builds arrive through the update feed and install on restart.
- **Yours.** Providers, keys and projects stay on your machine.

## Download

Grab the latest installer from the site (`/#download`) or from
[Releases](https://github.com/vintagecode-group/vintagecode/releases/latest). Windows 10/11 x64;
macOS and Linux builds follow the same release.

The publisher is not code-signed yet, so SmartScreen may warn on first run. Verify the SHA-256
shown on the download page before installing.

## Free key

1. Install and open VintageCode. The license screen shows a claim code.
2. Click **Get a free key** and complete one Work.ink gate.
3. The app polls, receives the key, activates, and opens. Nothing to paste.
4. Three devices per key, twelve months. Renewing is another free gate.

## Building from source

Requires Bun and Node 20+.

```powershell
bun install
cd src/packages/desktop
bun run script/sync-workspace.ts   # refresh hoisted workspace copies
bunx electron-vite build
bunx electron-builder --win nsis --x64 --publish never --config electron-builder.config.ts
```

The installer lands in `src/packages/desktop/dist/`. The desktop package needs
`OPENCODE_CHANNEL=prod` and the CLI version in `OPENCODE_VERSION` during the build.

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

## Layout

| path | what it is |
| --- | --- |
| `src/packages/desktop` | Electron shell, installer, updater, license gate, usage reset |
| `src/packages/app` | renderer: sessions, composer, settings, jailbreak packs |
| `src/packages/cli` | bundled engine CLI |
| `src/script/push.ts` | release pipeline: build, feed, Pages, GitHub |
| `keystore/` (sibling checkout) | license service and Work.ink gate |
| `site/` (sibling checkout) | landing page, download, update feed |

## License

The engine is open source under the MIT license. The packaging, licensing, updater and
support layer are ours.
