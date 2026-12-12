# Work list

## Release without GitHub Actions

    bash scripts/release/local-release.sh 2.2.9 --dry-run   # print every step, change nothing
    bash scripts/release/local-release.sh 2.2.9             # build, publish, deploy, check

Same dry run with no bash on the host (Windows, plain PowerShell):

    powershell -ExecutionPolicy Bypass -File scripts/release/local-release.ps1 2.2.9

It mirrors the seven steps and performs every read-only check the real run performs: the
`git credential fill` lookup (found or not, never printed), the installer size and the
`latest.yml` version in `dist/`, the tag lookup on the API, the three asset files, the two
`sed` rewrites applied in memory and diffed line by line, and the three public URL codes.
It writes nothing. What it cannot prove: that `electron-builder` builds, that uploads are
accepted, that `wrangler` deploys. Add `-NoNet` to drop steps 1, 3 and 7.

That script's own test runs it against fixture repos in `%TEMP%`, no network and no mocks:

    powershell -ExecutionPolicy Bypass -File scripts/release/local-release.test.ps1

Seven cases: the 2.2.8 -> 2.2.9 bump rewrites exactly two lines and leaves no stale asset
name, an already-current file reports no change, a missing download route fails instead of
shipping a feed that 404s, a missing `_redirects` fails, a bad version and an unknown flag
exit 1 and 2, and no version at all is refused.

It builds the installer, makes the release if the tag has none, uploads the installer, the
blockmap and `latest.yml`, points `site/updates` at the new tag, deploys both Pages
projects, then checks the three public URLs. The token comes from `git credential fill`
and is never printed. `--skip-build` uses the installer already in `dist/`.

The daily list is `UPGRADES-AUTO.md`: 100 upgrades that need no person, no GUI, no payment and no
GitHub Actions. Work it first, top to bottom, and tick with proof. The long backlog is
`UPGRADES.md`: 1000 upgrades in 20 areas, many of which need a person. This file holds the
current work; those two hold everything else.

The agent works through this list top to bottom. When the user says "continue", take the
first unchecked item, do it, run its check, commit, and tick it. Do not skip a blocked
item by starting a new one: mark it blocked and move on.

## Done

- [x] Reset button: confirm dialog, saved route, dead-route relaunch, result toast, log.
- [x] Key server live: `https://vintagecode-license.vintagecode.workers.dev`.
- [x] Work.ink gate: real gate gave 24 hours, token refused on replay, ladder `24 → 36 → 42`.
- [x] Key pass: signature checks against the public key, expires in 24 hours.
- [x] Seats: three devices per key, the fourth gets `403`.
- [x] Tests: 34 key-server tests, 9 reset-machine tests, app typecheck clean.
- [x] App-side lease check: 5 tests against a standard Ed25519 signer. It accepts a good
      lease and rejects another device, a changed payload, a foreign key and an expired
      lease.
- [x] Website live: `https://vintagecode.pages.dev`.
- [x] Windows build: portable app in `build/`, installer at
      `C:\Users\almod\Downloads\VintageCode-Setup.exe`.
- [x] Installer rebuilt from the fixed gate: `vintagecode-desktop-win-x64.exe`, 254 MB,
      version 2.2.8. The bundled gate calls the device check with the full id.

## Open

- [x] Public download for Windows: release `v2.2.8` created with the installer asset
      (266,157,987 bytes, `application/octet-stream`). Proven: `releases/latest` answers
      `302` to the tag, the asset answers `200` and the first bytes are `MZ`.
      URL: <https://github.com/syace01/vintagecode/releases/download/v2.2.8/VintageCode-Setup-2.2.8-win-x64.exe>
- [ ] **Blocked — macOS and Linux builds.** They come from the `release` workflow, and
      Actions cannot run: "your account is locked due to a billing issue". Fix at
      <https://github.com/settings/billing>.
- [x] **R2 no longer needed.** GitHub Releases hosts the installer, so the 254 MB file has
      a public link without R2 or Cloudflare Pages.
- [x] **Update feed live.** The built installer reads updates from
      `https://vintagecode-updates.pages.dev/`. That host did not exist (DNS `000`). It is
      now a Pages project that serves `latest.yml` and redirects the app file to the
      release. Proven: `latest.yml` answers `200`, the file URL answers `302` then `206`
      with bytes. Source of truth: `site/updates/`.
- [x] No more hand-editing the tag in `site/updates/_redirects`. `local-release.sh` step 5
      rewrites the tag in both release URLs and the `VintageCode-Setup-<version>-win-x64`
      asset name, then copies `dist/latest.yml` over `site/updates/latest.yml`. The second
      `sed` fires because `ASSET_BASE=VintageCode-Setup` matches the filename already in
      `_redirects`. Proven: reading step 5 against the current `_redirects` (v2.2.8) —
      `releases/download/v2.2.8` and `VintageCode-Setup-2.2.8-win-x64` are the two patterns
      replaced. The dry run Goal A asks for ran as `bash scripts/release/local-release.sh
      2.3.0 --dry-run` and exits 0: it prints the three uploads with their dist sizes (the
      exe is 264,891,203 bytes, the size `dist/latest.yml` gives for 2.3.0; the blockmap is
      278,427 and `latest.yml` 359, both measured by `stat`), the `v2.2.8` tag that step 5
      would rewrite, both deploy commands and the three codes step 7 expects. It writes
      nothing and runs no `sed`, so the bash rewrite still rests on that reading. The PS
      mirror of the same seven steps has its own run: `local-release.test.ps1` executes the
      2.2.8 -> 2.2.9 bump on fixture repos and checks both rewritten lines. Proof: `21
      passed, 0 failed`, exit 0. That test was red before this: it searched the whole output
      for the old asset name, and step 5 prints every changed line on purpose, so the
      `before:` line matched it. It now reads the two `after :` lines and fails when fewer
      than two are printed.
- [ ] **Publish 2.3.0, or drop it.** Blocked: a release is a deploy, so it waits for a yes.
      The old wording said `dist/` held a finished 2.3.0 installer. It does not: `dist/` is
      gone on this machine (checked 2026-12-11), and the feed and the newest release both
      still serve 2.2.8. So `--skip-build` is wrong now. The publish needs a build first:
      `bash scripts/release/local-release.sh 2.3.0`. Until then the dry run above and
      `local-release.test.ps1` are the only proof of the path.
- [ ] **The daily list has no open line left.** `UPGRADES-AUTO.md` is 100 of 100 done, and
      every line in **Open** above needs a person: a yes for the release, a Work.ink link id,
      or a hand on a real install. A new batch of 100 is only written when you ask for it.
- [ ] Set `WORKINK_LINK_ID` from the Work.ink dashboard (Key System → link). Optional.
      It stops a token from a different link from minting a key.
- [ ] Gate inside the real app: install `VintageCode-Setup.exe`, finish one gate, and
      watch the app take the key without a paste. The gate had a device-id bug that
      stopped it opening after a real gate; it is fixed, but not yet seen working.
- [ ] Second and third gate on one device, to see 36 and then 42 hours.
- [ ] Check the reset flow on a clean machine: no saved route, no Tor, then one with a
      dead saved route (it must relaunch on a direct route once).

## When a GitHub Actions workflow does not start

A workflow that never runs, with no failed step, is usually money, not code.

1. Open **github.com/syace01/vintagecode/actions** and read the top of the run list. A block says **billing** or
   **payment** in place of the run.
2. Open **Settings → Billing → Plans and usage**. Private repositories use paid minutes; a public repository is free.
3. Fix the payment method, or spend the free allowance. Then the workflow starts on the next push.
4. If it still does not run, check **Settings → Actions → General**: actions must be allowed, and the workflow must be in
   the default branch.
5. Do not change the workflow file to get around a billing block: it fails the same way.

Until billing is fixed, the release path is the local one: `push.bat` builds the installer and the feed on this machine,
and `bun scripts/build-report.ts` gives the lines for the notes. The workflow only repeats what the script does.

## Rules

- A mission with a goal that cannot be tested is not started. A mission that starts inventing work stops.
- The weekly twenty minutes are in `docs/weekly.md`: six numbers, a repo review, and the one item that needs a person.

- Change code only after its check passes. A failing check is fixed, not skipped.
- One commit per item. Push to `main`.
- Never print secrets. They stay in `keystore/.dev.vars` and Cloudflare secrets.
