# How to release, in ten lines

1. `git status` is clean and `bun scripts/version.ts` says every manifest agrees.
2. Run the checks: `bun test ./scripts`, then `bun run typecheck` in `src/packages/desktop`.
3. `bun scripts/check-assets.ts` finds the icons; `bun scripts/check-disk.ts` finds 5 GB.
4. `bun scripts/clean.ts --write`, so no old output goes into the installer.
5. `push.bat` (or `push.bat --version 2.4.0`) builds the installer and the feed.
6. `bun scripts/bundle-size.ts --check` is under 10 %.
7. Install it once, from the build, and open it.
8. Commit and push the version bump that `push.ts` wrote.
9. Tag `v<version>` only after steps 1–8 pass, then watch the release workflow. A tag on a red commit is a release that
   never builds.
10. Put the build lines in the notes: `bun scripts/build-report.ts`.

# Building an installer by hand, for a check

Two commands, and one trap worth knowing.

```bash
cd src/packages/cli
OPENCODE_TARGET=windows-x64-baseline bun run script/build.ts --skip-install --skip-web-ui   # 14.5 s
cd ../../packages/desktop
export OPENCODE_CHANNEL=prod            # NOT `OPENCODE_CHANNEL=prod bun run build && bunx …`
bun run build && bunx electron-builder --win nsis --x64 --publish never
```

The trap: in `VAR=prod command1 && command2`, the variable reaches **only** `command1`. Written that way, `bun run build`
was prod and `electron-builder` was dev, so the installer came out named **VintageCode Dev** with the dev data folder. Use
`export`, or put the variable before each command.

Measured here on Windows 10: CLI target 14.5 s, app build and packaging 2 m 11 s, repackaging the same app 50.2 s. Prod
installer: **211.5 MB**, ProductName `VintageCode`, FileVersion 2.3.0.

Then read it back instead of trusting it:

```bash
bun scripts/check-installer.ts          # prod
bun scripts/check-installer.ts --dev    # the dev build
```

It prints the size, the product name and the file version, and fails on the wrong name, a version that does not match
`package.json`, or 250 MB and over. That is what caught the dev name on a prod build.

# Two ways to make a release

|  | on this machine (`push.bat`) | in GitHub Actions |
| --- | --- | --- |
| Builds with | the tools installed here | `windows-latest`, pinned by `.bun-version` |
| Bundled CLI | `build.bat` line 85 builds it | a step builds it before `push.ts`, which never runs `script/build.ts` |
| Publishes the feed | `push.bat --deploy` | `push.ts --deploy`, with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; a step fails first if they are unset |
| Writes the version back | you commit the bump | a step commits `site/updates`, the version and the lockfile with `[skip ci]` |
| Needs | this laptop awake, a warm cache | a runner, and Actions minutes |
| Fails when | the machine sleeps, or a disk is full | billing is blocked, or a step breaks on a clean box |
| Writes | installer, `latest.yml`, checksums, release | the same, plus the build lines in the notes |

The local path is the one that has worked so far. The workflow is the one that runs without a person. When they disagree,
the local build is the truth and the workflow is the bug.

## One writer for the feed's redirects

`site/updates/_redirects` is written by `src/script/redirects.ts`, and nothing else. `push.ts` and `local-release.sh` both
call it, so the tag, the asset name and the rules cannot drift apart. `local-release.sh` uploads its asset as
`vintagecode-desktop-win-x64-<version>.exe`, the same name `push.ts` uses; it used to say `VintageCode-Setup-...`.

`scripts/release/local-release.ps1` still previews the **old** sed rewrite, because its tests run against a fixture that
holds no generator. Do not use it to predict what a release will write.

## The dev and beta channels

A channel other than prod writes its feed to `<out>/<channel>/`, so the app asks for `/dev/latest.yml`. Pages reads **one**
`_redirects` per deploy, at the root, and ignores a copy in a subfolder — so a channel's download rules are merged into the
root file, and only that channel's own lines are replaced. A dev release therefore keeps the prod rules, and a prod release
keeps the dev ones. Checked with a dry run: after a prod run at 2.3.0 and a dev run at 2.4.0, the root file carried both.

## Before a release, on every push

`checks.yml` runs the privacy, docs, a11y, CSS, icon, version, toolchain, secret and user string checks, `bun test ./scripts`,
the desktop typecheck, and the key store tests. All of them must pass before a tag is worth making.

# A runner on this machine

A workflow can be run locally with `act` (`brew install act`, `choco install act-cli`), but it needs Docker, and a Windows
runner in Docker is not the same as `windows-latest`. For this repository the cheaper local check is the same steps by
hand: the ten lines at the top of this file. Use `act` only to debug the YAML, not to trust a build.

# Building with no network, from a warm cache

A build needs no network once the packages are in place. This is how to do it on a machine that has built before:

```bash
cd src && bun install --frozen-lockfile --offline    # packages from the local cache, nothing downloaded
cd packages/desktop && bun run build                  # main, preload and renderer
```

Measured here: `bun install --frozen-lockfile --offline` answered `Checked 1863 installs across 2287 packages (no
changes)` in 200 ms. If the cache is cold the install fails with a message that names the missing package, and the fix is
one online install — not a change to the build.

# The 2 GB limit, and what happens at it

A GitHub Release asset can be at most **2 GB**. The Windows installer is about 250 MB, so there is room, but the
`.dmg` that carries the engine and the `latest.yml` beside it count against the same release. If an asset ever goes
over: split the installer (NSIS supports a web installer that downloads its payload), or publish the large file on the
Pages mirror and point the feed at it with `_redirects`.

A release that needs two attempts because of this wastes a tag. Check the built size before tagging:

```bash
ls -l src/packages/desktop/dist/*.exe src/packages/desktop/dist/*.dmg
```

# Checking a download against its published checksum

Every release carries `SHA256SUMS-Windows.txt`, `SHA256SUMS-macOS.txt` and `SHA256SUMS-Linux.txt`, one line per
file: the sha256, two spaces, the file name. Each list is written on the machine that built the files, right
before they are uploaded.

## Check a download you already have

Put the file and its list in one folder, then run one command:

```bash
sha256sum -c SHA256SUMS-Windows.txt      # macOS: shasum -a 256 -c SHA256SUMS-macOS.txt
```

`OK` on every line means the file is the one CI built. `FAILED` means the bytes changed after the upload: delete
the file, do not run it, and download it again from the release page.

## Check a whole release, the same way CI does

```bash
bun scripts/release-sums.ts <folder with the downloaded files> --verify SHA256SUMS-Windows.txt
```

It prints `missing:` for a file the list names and the folder does not hold, `changed:` for a wrong sum, and
`N file(s) match` when every line is good. It exits 1 on the first problem, so a script can use it.

The list covers the installer and the files that travel with it (`.blockmap`, the update `latest.yml` or
`latest-mac.yml`, and the `.json` feed), because an update is only as good as the file it points at.
