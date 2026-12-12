# Checks no test can do

A test runs code. These need a person, a screen, or a network, and none of them is covered by the suites in this
repository. Run the list before a release; write the date and the build beside each line.

## Waiting on one decision, today (2026-12-12)

Three actions and one file. None is a code change, and each closes named lines in `UPGRADES.md`.

| action | command | what it closes |
| --- | --- | --- |
| Deploy the landing page | `bunx wrangler pages deploy site --project-name vintagecode --branch main` | the CSP and HSTS of 581, the skip link and the "Your data" section, and the daily `tls.yml` job |
| Deploy the key server | `cd keystore && bunx wrangler deploy` | the missing HSTS and `nosniff` on the live worker, and the plain-http answer of 599 |
| Install this build | run `src/packages/desktop/dist/vintagecode-desktop-win-x64.exe` | the install, upgrade and remove lines below (692 to 696), and the runtime half of 539 |
| Delete or port the older script | `scripts/release/local-release.ps1` | it previews a rewrite that no longer exists; it says so in `docs/release.md` |

## A release build, installed (not a dev run)

- [ ] The installer finishes, the app starts from the Start menu, and About shows the version in `latest.yml`.
- [ ] The update check runs at launch and every ten minutes, and an update installs on restart (needs a real feed).
- [ ] The old build is kept if a download fails: pull the network during a download and start again.
- [ ] Safe mode: `--safe-mode` starts with plugins off (`docs/recovery.md`).
- [ ] The reset tests on a real install: usage reset, a locked data folder, a full disk (`docs/recovery.md`).
- [ ] The developer tools stay shut in a release build; `VINTAGECODE_DEVTOOLS=1` opens them.

## A screen

- [ ] The gate opens, a key activates, and the status bar counts down (`docs/keyboard.md`, step 8).
- [ ] The keyboard-only pass in `docs/keyboard.md`, all ten steps.
- [ ] One provider is set up and one message is answered, on a clean profile.
- [ ] The window at 100 %, 150 % and 200 % text size, and at 800 × 600.

## The network and the services

- [ ] One gate end to end with a real Work.ink link and `WORKINK_API_KEY` set (`/health` says `verify`).
- [ ] The key server down: the gate says so in one sentence and the app still opens (`docs/recovery.md`).
- [ ] The site on a phone: one column, the download button reachable, no sideways scroll.
- [ ] The daily TLS check's report is empty (`bun scripts/check-tls.ts`, `.github/workflows/tls.yml`).

## The machine these checks have run on

- **Windows 10, version 10.0.19045** (22H2), x64. A renderer build and the whole script suite run here, and a full
  installer build was made here on 2026-12-11: **2 m 8.9 s** for build and package, installer **237.1 MB**, exit 0.
- A **prod** installer was made afterwards on the same machine: `OPENCODE_CHANNEL=prod`, ProductName **VintageCode**, FileVersion
  **2.3.0**, **211.5 MB**, and the app started from it and wrote to `%APPDATA%\ai.vintagecode.desktop`.
- A prod build needs the bundled CLI first. One target is enough and takes 14.5 s; the full CLI build emits every platform
  and did not finish in twelve minutes here.
- First window, three starts: shown **54–81 ms** after the entry module (median 78), every layer ready at 228–265 ms.
- The four suites on 2026-12-12: **scripts 206 pass**, **keystore 175 pass**, **app 345 pass**, **desktop 663 pass and 1
  fail**. The failure is `script/windows-installer.test.ts`, which needs PowerShell 7 (`pwsh`) to compile the installer
  script. This machine has Windows PowerShell **5.1.19041.3803** and no `pwsh`, so that one test cannot run here. The
  typecheck answers `No type errors in 3,458 files`.
- **Every package, run once on 2026-12-12.** 22 of the 30 packages with a test script pass. Three fail when the machine is
  loaded and pass alone — `patchmark` (a linear-time bound of 200 ms), `server` (an artifact route in 5 s), `util` (an OTLP
  span in 6 s) — so **do not run these suites in parallel**; that is how they failed. `tui` has **8 real failures** (plugin
  layers, slots, watchers, 1,624 pass), `core` did not finish in 400 s, and `desktop` fails only the `pwsh` test.
- Windows 11, a fresh user account, no GPU drivers and antivirus on: **not tested.** Those are separate lines in
  `UPGRADES.md` for that reason.

## Install, upgrade and remove

- [ ] Install over the older version with the app open: the window closes, the new version starts, and the settings are
      still there.
- [ ] Remove the app in **Settings → Apps**. Three lines: the app and its shortcuts go, the background service is gone
      (Task Manager shows no VintageCode process after a restart), and the data folder stays.
- [ ] The data folder, `%APPDATA%\VintageCode`, still holds the keys, projects and logs after the removal. Remove it by
      hand only if that is what you want.

## The services

- [ ] A rotation done once, on paper and then for real (`docs/rotation.md`).
- [ ] The leak plan read by one other person, and the first step tried on a staging worker (`docs/leak.md`).
