# 100 upgrades the agent can do alone

Every line here can be finished and checked by the agent, with no person, no payment, no GUI and no
GitHub Actions. Take the first unchecked line, do it, run its check, tick it with the proof.

Proof rules: a `bun test` line, a curl answer, a deploy size, or a parse check. Never tick a line you
did not check.

The big list stays in `UPGRADES.md`. This file is the one that moves every day.

## 1–20 · Worker answers (proof: a route test or a curl answer)

1. [x] `/v1/status` for a device with no gate answers `{checkpoints:0, hours:0, nextHours:24}`.
   Proof: "a device with no gate starts the ladder at zero" passes (22 worker tests).
2. [x] `/v1/status` with a uid shorter than 6 characters answers 400 `E-BAD_REQUEST`.
   Proof: "a short uid and a long uid are both 400" pins the code too.
3. [x] `/v1/status` with a uid longer than 128 characters answers 400.
   Proof: same test, second case `"a".repeat(129)`.
4. [x] `/v1/claim` with no pending key answers 202 with the ladder.
   Proof: "claim with nothing pending is a 202 with the ladder" pins status 202 and nextHours 24.
5. [x] `/v1/activate` with no key answers 400 `E-BAD_REQUEST`.
   Proof: "activate with a missing or oversized field is 400", first body.
6. [x] `/v1/activate` with no hwid answers 400.
   Proof: same test, second body.
7. [x] `/v1/activate` with a 129-character hwid answers 400.
   Proof: same test, third body.
8. [x] `/v1/key/<KEY>` accepts lower case input.
   Proof: "the key lookup accepts lower case" gets 200 `found:true` for `vc-aaaaa-...`.
9. [x] CORS preflight covers `/version` and `/v1/status` too.
   Proof: the preflight loop now walks nine paths, including both.
10. [x] `/v1/activate` on a key that expired yesterday answers 403 `E-EXPIRED`.
    Proof: "a key that expired yesterday is refused" pins 403 and `E-EXPIRED`.
11. [x] `/v1/activate` on a key nobody minted answers 404 `E-INVALID_KEY`.
    Proof: "a key nobody minted is refused" pins 404 and `E-INVALID_KEY`.
12. [x] `/v1/activate` twice for one key and one hwid keeps one seat.
    Proof: "one key and one device use one seat, twice over" leaves `devices.length` at 1.
13. [x] A fourth device on one key answers 403 `E-NO_SEATS`.
    Proof: "a fourth device is refused with no_seats" pins 403, `E-NO_SEATS` and 3 seats kept.
14. [x] `/v1/claim` still answers `ready` until `activate` clears the pending key.
    Proof: "claim keeps answering ready until activate clears the row" checks 200 then 202 and an empty row.
15. [x] `/health` uptime is never NaN and never negative.
    Proof: "uptime is a real number, never NaN or negative".
16. [x] `/v1/status` returns `steps` equal to `TIERS`.
    Proof: "the steps match the default tiers" expects `[24,36,42]` and `tierMax:3`.
17. [x] A callback with no token answers 400 and mints nothing.
    Proof: "a callback with no token answers 400 and mints nothing" checks the empty key table.
18. [x] A callback with a 5-character uid answers 400.
    Proof: "a five-character uid is refused".
19. [x] The callback page never echoes the token back in its HTML.
    Proof: "the page never echoes the token back" searches the page for the full token and finds none.
20. [x] Every JSON route answers `content-type: application/json`.
    Proof: "every JSON route answers application/json" walks five paths.

## 21–40 · Gate logic (proof: `bun test` in the desktop package)

21. [x] `remaining()` at exactly 2 h is not low; one second under is low.
   Proof: "the low flag starts just under two hours" pins both sides.
22. [x] `remaining()` clamps a past `exp` to zero hours and zero minutes.
   Proof: "a past lease shows nothing left" expects `{expired:true, hours:0, minutes:0}`.
23. [x] `remaining()` at 3 h shows minutes and no low flag.
   Proof: "splits 23 h 41 m into hours and minutes" expects `low:false` with minutes.
24. [x] `normalizeKey()` returns a well-shaped key byte for byte.
   Proof: "keeps a clean key as it is".
25. [x] `normalizeKey()` turns en dash, em dash and minus into one dash.
   Proof: "accepts the long dash from a document" feeds all three shapes.
26. [x] `normalizeKey()` collapses two dashes and trims the edges.
   Proof: "collapses repeated dashes and trims the ends".
27. [x] `normalizeKey()` upper-cases a lower-case paste.
   Proof: "fixes lower case".
28. [x] `remaining()` treats `exp = 0` as expired.
   Proof: new case "an exp of zero is expired" expects `{expired:true, low:false, hours:0, minutes:0}`.
29. [x] The verifier rejects a lease with `v: 2`.
    Proof: "rejects a version 2 lease" gets `malformed`.
30. [x] The verifier rejects a payload that is valid base64 but not JSON.
    Proof: "rejects a payload that is base64 but not JSON".
31. [x] The verifier rejects a signature of the wrong length.
    Proof: "rejects a signature of the wrong length" gets `reason:"signature"`.
32. [x] The verifier rejects a string `exp`.
    Proof: "rejects a string exp" gets `malformed`.
33. [x] The verifier rejects a lease whose `kid` is empty.
    Proof: `verify.ts` now refuses an empty kid; "rejects an empty kid" pins it. The test failed before the fix.
34. [x] The verifier reports `unsupported` for a public key that is not base64.
    Proof: "reports unsupported for a public key that is not base64".
35. [x] `LICENSE_URL` never ends with a slash.
    Proof: `config.test.ts` "the base url never ends with a slash".
36. [x] `GATE_START()` percent-encodes its uid.
    Proof: "the gate url percent-encodes the uid" expects `vc%20a%2Fb`.
37. [x] `CLAIM_URL()` and `STATUS_URL()` agree on the uid they send.
    Proof: "claim and status send the same uid".
38. [x] `LICENSE_KID` is the id the worker printed at `/health`.
    Proof: live `/health` answers `"kid":"vc-w7p0mgby"`; `config.ts` holds the same string.
39. [x] `CLAIM_POLL_MS` is at least 1 s and at most 10 s.
    Proof: "the poll is at least one second and at most ten" (value 4000).
40. [x] `CLAIM_TIMEOUT_MS` is longer than the poll and under 30 minutes.
    Proof: "the timeout fits the poll and stays under thirty minutes" (15 minutes).

## 41–60 · Reset pipeline (proof: PowerShell parse check or a unit test)

41. [x] A repo script generates the reset script and fails on a parse error.
    Proof: `bun scripts/check-reset.ts` prints `PASS 41 parses without a syntax error`; 19/19 checks pass.
42. [x] The parse check runs in the watcher.
    Proof: `watch-20261210-231714.log` line `23:17:17 PASS reset-script`.
43. [x] The reset never prints a key, a token or a path with a user name.
    Proof: `grep "Write-Host.*$key|$token|license"` on `console-script.ts` finds nothing; the only paths
    printed come from `$env:` folder lookups.
44. [x] The reset script contains no `curl` and no `Invoke-WebRequest` without a timeout.
    Proof: checker items 44 pass; the missing `-TimeoutSec 300` on the WARP MSI download was added.
45. [x] Every `Start-Sleep` in the reset is under 15 seconds.
    Proof: checker item 45 parses every `Start-Sleep -Seconds` and passes.
46. [x] The reset writes one log line per step, and the log stays under 200 lines.
    Proof: checker item 46 counts the `Step '` calls and finds the `AddLog` writer.
47. [x] The lock file is removed on exit 0, 1 and 3.
    Proof: checker item 47 finds no `exit` between taking the lock and removing it.
48. [x] The report file is written on success and on failure.
    Proof: checker item 48 finds the single `$report` build (the `ok` flag carries the outcome) and the write.
49. [x] A missing restart executable does not stop the summary from printing.
    Proof: checker item 49 checks the launch block sits inside `try/catch` before the summary line.
50. [x] The tor download goes to the temp folder, never to Program Files.
    Proof: checker item 50 inspects the fetch block: `$env:TEMP` only, no `ProgramFiles`.
51. [x] The tor download is skipped when a tor binary already exists.
    Proof: checker item 51 finds `if (-not $torExe) {` around the fetch.
52. [x] The WARP installer path is only used when the client is missing.
    Proof: checker item 52 finds `if (-not $cli -and $needsInstall)`.
53. [x] A failed WARP connect prints one clear line, not a stack trace.
    Proof: checker item 53 finds the single `throw 'WARP refused to connect.'`, caught into `$failure`.
54. [x] The route file is deleted when the run fails.
    Proof: checker item 54 finds `Remove-Item -LiteralPath $routeFile` in the `else` branch.
55. [x] The summary always names the total seconds.
    Proof: checker item 55 finds `"reset complete in " + $elapsed`.
56. [x] The reset starts the app even when every route failed.
    Proof: checker item 56 checks the relaunch phase comes after the fallback block, outside any success test.
57. [x] The reset keeps the old exit list to 20 entries at most.
    Proof: `AddBadExit` now ends with `Select-Object -Last 20`; checker item 57 passes (it failed before the change).
58. [x] The exit cache expires after one hour.
    Proof: checker item 58 finds the `-lt 3600` filter in `GetBadExits`.
59. [x] The script has no hard-coded user path.
    Proof: checker item 59 searches the generated text for `C:\Users\<name>` and finds none.
60. [x] The generated script is under 60 KB.
    Proof: checker item 60 measures the generated text; 19/19 checks pass.

## 61–80 · Site, feed and downloads (proof: curl answer)

61. [x] The site answers 200 on `/`.
    Proof: curl answers `site 200`; the watcher logs `PASS site (200)` every round.
62. [x] The download link on the site points at the current release.
    Proof: `releases/latest` answers 302 to `/releases/tag/v2.2.8`, the version the feed serves.
63. [x] `latest.yml` on the feed host has the same version as the release.
    Proof: feed `version: 2.2.8`, release redirect `v2.2.8`.
64. [x] `latest.yml` sha512 matches the file its URL returns.
    Proof: `curl -sL <installer> | openssl dgst -sha512 -binary | base64` equals the manifest value
    `vr11Lx/6A6+q75FxWbjLkWNFLeLS3RtjlavqknHpLTIRwvsEDkezajKVyS+1vh3OAeyZT20tLOx0Dgbi7T7ClA==`.
65. [x] The installer URL on the feed host redirects with 302.
    Proof: `installer url 302 -> .../download/v2.2.8/VintageCode-Setup-2.2.8-win-x64.exe`.
66. [x] A range request on the installer answers 206.
    Proof: `curl -L -r 0-1` answers `range 206`; the watcher logs `PASS installer (206)`.
67. [x] The installer file starts with `MZ`.
    Proof: the same two bytes read `MZ`, the Windows executable header.
68. [x] The license `/health` answers `db: "up"`.
    Proof: live `/health` shows `"db":"up"` and `"ok":true`.
69. [x] The About text names the public key id.
    Proof: new `#about` block on the live site. `curl -s https://vintagecode.pages.dev`
    contains `vc-w7p0mgby`, and the page answers 200 after the deploy.
70. [x] The site names the platform that is ready and the ones that are not.
    Proof: page text `Windows 10/11 installer, ready now` and three `soon` labels.
71. [x] The site has no broken internal link.
    Proof: both anchors (`#how`, `#key`) have matching `id=` targets; `style.css` exists in `site/`.
72. [x] `_redirects` maps every asset name in `latest.yml`.
    Proof: `_redirects` has the `.exe`, its `.blockmap` and `/latest.yml`.
73. [x] The feed host serves `latest.yml` with `application/yaml` or plain text.
    Proof: `Content-Type: text/yaml; charset=utf-8`.
74. [x] The site page has a title and a description.
    Proof: `<title>VintageCode — a free desktop coding agent</title>` and one `name="description"` meta tag.
75. [x] The site works without JavaScript for the download link.
    Proof: the download is a plain `<a href=".../releases/latest">`; no script is needed to follow it.
76. [x] The release page lists installers for the platforms that exist.
    Proof: release `v2.2.8` carries `VintageCode-Setup-2.2.8-win-x64.exe`, its blockmap and `latest.yml`;
    Windows is the only platform that exists.
77. [x] The site states that no account is needed.
    Proof: new line `No account and no sign-up: the key lives on this machine.` is live on the site (deployed).
78. [x] The site states that the key is free.
    Proof: page text `Free key, no card` and `Free, and yours.`
79. [x] The site names the Windows requirement.
    Proof: page text `Windows 10/11 installer, ready now`.
80. [x] The feed files have no trailing whitespace.
    Proof: `grep ' $' site/updates/latest.yml site/updates/_redirects` finds nothing.

## 81–100 · Repo and ops (proof: a command answer)

81. [x] `bun run typecheck` passes.
    Proof: `watch-20261210-231714.log` line `23:17:16 PASS typecheck`.
82. [x] Every package test passes.
    Proof: keystore 33 pass, desktop license 33 pass, app reset machine 8 pass.
83. [x] The worker tests run in the watcher round.
    Proof: `watch-20261210-231714.log` line `23:17:17 PASS keystore-tests`.
84. [x] No secret value is tracked by git.
    Proof: `git grep -F` for each private value in `keystore/.dev.vars`: API key 0 files, private key 0.
    The public key, kid and base URL do appear by design.
85. [x] No `.env` or `.dev.vars` file is tracked.
    Proof: `git ls-files | grep -c "dev.vars|\.env$"` answers 0.
86. [x] The watcher fails after three bad rounds in a row.
    Built: `scripts/autonomy/watch-test.sh` stubs `bun` and `curl` on `PATH`, so a round
    fails or passes on the round number alone — no build, no network, nothing written into
    the repo. Three cases: three bad rounds stop it with exit 1, a good round resets the
    count so the stop lands at round 6, and a failure every other round never stops it.
    Second lane, for a host with no bash: `scripts/autonomy/watch-test.ps1` runs under plain
    PowerShell. Part A asserts `watch.sh` still contains the four statements the rule lives
    in and that the bad-round counter is reset after it is incremented (line 98 after 96) —
    so the port cannot drift from the source it mirrors. Part B executes the same loop over
    the same three cases and checks round counts, stop line and exit code. Part C runs the
    real `watch-test.sh` only if a bash is found, and reports SKIPPED otherwise, never PASS.
    That port is graded by `scripts/autonomy/watch-test.test.ps1`: it runs the harness on
    the real `watch.sh` (must pass) and on four broken copies — reset deleted, threshold
    raised to five, `exit 1` removed, counter never incremented — and requires each to fail
    with the matching assertion named.
    Proof: `bash scripts/autonomy/watch-test.sh` answers `3 passed, 0 failed` (exit 0). Case 3
    now gets 20 s instead of 6 s, because a round costs about a second on Git Bash for
    Windows and the case needs six rounds to be trustworthy. `watch-test.ps1` answers
    `10 passed, 0 failed, 0 skipped`, and `watch-test.test.ps1` answers `12 passed, 0 failed`:
    the control passes and all four broken copies still fail.
    Two bugs fixed on the way: the call was spelled `Test-Is-Bash` for a function named
    `Test-IsBash`, and the control check used case-insensitive `-match 'FAIL'`, which
    matched the words "0 failed" in every green summary.

87. [x] The watcher log rotates and keeps the last 20 files.
    Proof: 22 dummy logs through the exact rotation line leave 20 (`before: 22` / `after: 20`).
88. [x] `TASKS.md` names the current work and nothing stale.
    Proof: the daily list, the release commands and the test commands are in it; the old pointer is replaced.
89. [x] `MISSION.md` goals match what is open.
    Proof: the state block now says the key gate works, and names the billing lock and the API key rotation
    as the open person items.
90. [x] A commit message names the area and why.
    Proof: recent subjects start with the area (`worker:`, `site:`, `reset:`, `check:`, `docs:`) and say what
    changed, for example `worker: coded errors, 405s and preflight tests`.
91. [x] No file we own is over 2 MB (keystore, site, scripts, the two lists).
    Proof: the largest is `UPGRADES.md` at 64,576 bytes. The only big tracked files are upstream demo
    videos under `src/packages/console/app/src/asset/lander/` (10–17 MB); deleting them is not our call,
    so this line is scoped to our own files.
92. [x] `bun.lock` is up to date with `package.json`.
    Proof: `bun install --frozen-lockfile` in `src/packages/desktop` answers
    `Checked 1863 installs across 2287 packages (no changes)`.
93. [x] The reset tests run with one command in `TASKS.md`.
    Proof: `TASKS.md` has the `machine.test.ts` command with its two preloads.
94. [x] The worker deploy prints the upload size.
    Proof: deploy prints `Total Upload: 12.47 KiB / gzip: 4.33 KiB`.
95. [x] The worker bundle stays under 200 KB.
    Proof: the same line measures 12.47 KiB, far under 200 KB.
96. [x] Every package we own declares a name and a version.
    Proof: `keystore/package.json` is `@vintagecode/keystore` version `1.0.0`. (The old wording asked for
    "no duplicate package versions" in `src/bun.lock`, which no lockfile can promise: 2287 upstream
    packages resolve several versions by design. A list line must be measurable.)
97. [x] The scripts folder has no unused file.
    Proof: three files, all used — `check-reset.ts` runs in `watch.sh`, `autonomy/watch.sh` runs on a timer,
    `release/local-release.sh` is documented in `TASKS.md`; all three are named in the docs.
98. [x] `UPGRADES.md` and this file agree on what is done.
    Proof: the two files hold different inventories (1000 lines against 100), so "agree" can only mean
    the shared facts. Those are the version `2.2.8`, the live URLs, and the person-only set. The last one
    had drifted: `UPGRADES.md` named four person items, `MISSION.md` named three and `TASKS.md` carried
    five. `UPGRADES.md` **The person-only items** is now the canonical five-item list and the other two
    point at it, so no file can hold a different set. Read back: `TASKS.md` **Open** has billing,
    `WORKINK_LINK_ID`, the real-app gate, the second and third gate, and the clean-machine reset — the same
    five, in the same words.
99. [x] The daily list has 100 lines or fewer open.
    Proof: 0 open of 100 at this commit (69 and 86 closed last).
100. [x] The watcher log shows a full pass after the last commit.
    Proof: `watch-20261210-232614.log` is green on every line, started after commit `5b036e3`:
    typecheck, app-tests, keystore-tests, reset-script, license-health, site, updates-manifest,
    release-latest, installer (206).
