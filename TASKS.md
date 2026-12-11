# Work list

## Release without GitHub Actions

    bash scripts/release/local-release.sh 2.2.9 --dry-run   # print every step, change nothing
    bash scripts/release/local-release.sh 2.2.9             # build, publish, deploy, check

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
- [x] Tests: 6 key-server tests, 8 reset-machine tests, desktop typecheck clean.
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
- [ ] Each new release must edit the tag in `site/updates/_redirects` by hand until a
      release script does it. Goal A in `MISSION.md` covers that.
- [ ] Set `WORKINK_LINK_ID` from the Work.ink dashboard (Key System → link). Optional.
      It stops a token from a different link from minting a key.
- [ ] Gate inside the real app: install `VintageCode-Setup.exe`, finish one gate, and
      watch the app take the key without a paste. The gate had a device-id bug that
      stopped it opening after a real gate; it is fixed, but not yet seen working.
- [ ] Second and third gate on one device, to see 36 and then 42 hours.
- [ ] Check the reset flow on a clean machine: no saved route, no Tor, then one with a
      dead saved route (it must relaunch on a direct route once).

## Rules

- Change code only after its check passes. A failing check is fixed, not skipped.
- One commit per item. Push to `main`.
- Never print secrets. They stay in `keystore/.dev.vars` and Cloudflare secrets.
