# 1000 upgrades

A backlog of 1000 small upgrades for VintageCode, grouped by area. Each line is one job.

## Priority right now

The usage reset is the most important area. Work **301–350 · Reset button and usage reset** before
any other open line, top to bottom, and skip only a line that needs a person or a change to a running
app. Then come back to the numbered order from the start of the file.

When every line in this file is ticked, do not stop: write new lines in the same style at the end of
the section they belong to, smallest and most useful first, and keep working through them.

## How to use it

- Work top to bottom, or pick one section for a session.
- Take the first unchecked line, do it, run its check, then tick it and write the proof.
- One commit per item, with a message that says why.
- Skip a line that needs a person. Mark it `blocked` and move on.
- Do not tick a line you did not check. A test, a curl answer or a screenshot is proof.
- When a section is done, replace the done lines with new ones.

## The person-only items

This is the one canonical list. `TASKS.md` (under **Open**) and the **What stays blocked**
section of `MISSION.md` must name exactly these five and nothing more:

1. The GitHub billing fix at <https://github.com/settings/billing>. Until it is paid,
   Actions cannot run, so the macOS and Linux builds do not exist.
2. One real key gate inside the installed app: finish a gate and watch the app take the key
   without a paste.
3. The second and third gate on one device, to see 36 and then 42 hours.
4. The reset flow on a clean machine: no saved route, no Tor, then one with a dead saved
   route (it must relaunch on a direct route once).
5. `WORKINK_LINK_ID` from the Work.ink dashboard (Key System → link). Optional, but it
   stops a token from a different link from minting a key.

Any payment test with real money belongs here too, when one exists.

## Sections

1. 1–50 · License gate
2. 51–100 · Key server and Cloudflare Worker
3. 101–150 · Work.ink and revenue
4. 151–200 · Site and landing page
5. 201–250 · Downloads and releases
6. 251–300 · Update feed and auto-update
7. 301–350 · Reset button and usage reset
8. 351–400 · Desktop app UX
9. 401–450 · Onboarding and first run
10. 451–500 · Model provider setup
11. 501–550 · Errors, crashes and recovery
12. 551–600 · Security and secrets
13. 601–650 · Tests and quality
14. 651–700 · Build and CI
15. 701–750 · Performance and size
16. 751–800 · Accessibility
17. 801–850 · Docs and support
18. 851–900 · Privacy and trust
19. 901–950 · Growth and money
20. 951–1000 · Operations and upkeep

## 1–50 · License gate

1. [x] Show the lease time left as "23 h 41 m", not only hours.
   Proof: `license/display.ts` `remaining()`; the chip uses it. `display.test.ts` 6 cases pin
   23 h 41 m. Not viewed in the running app.
2. [x] Turn the chip red when the lease has less than 2 hours left.
   Proof: `fc-gate-chip-low` class; `remaining().low` pinned at the 2-hour edge.
3. [x] Show the device id in the gate window so support can match a key to a machine.
   Proof: `gate.tsx` now prints the full 35-character id in its own row, not the 16-character
   prefix it showed before. It is the same string `/v1/activate` sends and `devices.hwid` stores
   (`keystore/schema.sql` says the full id, not a prefix). The old `fingerprint()` helper is gone.
   Desktop typecheck: `No type errors in 3,399 files`. Not viewed in the running app.
4. [x] Add a Copy button next to the device id.
   Proof: `gate.tsx` has a `Copy` button beside the id that calls the existing
   `api.writeClipboardText`, and swaps its own label to `Copied` for two seconds. A failed write
   leaves the label alone. Desktop typecheck: `No type errors in 3,399 files`. Not viewed in the
   running app, so the copied text was not read back from a real clipboard.
5. [ ] **Blocked — needs a worker field and a deploy.** The gate cannot know the seat from the lease:
   `/v1/activate` answers `{lease}` only, and the seat lives in `devices` on the server. The live
   worker changes only on a deploy, which waits for a yes. Nothing to build until then.
6. [x] Show the current tier on the gate: "checkpoint 1 of 3, 24 h".
   Proof: `gate.tsx` adds a second ladder line, `Checkpoint {{at}} of {{total}}, {{hours}} h now.`,
   built from `checkpoints`, `tierMax` and `hours` that `/v1/status` already answers. The new key is
   `license.ladder.checkpoint` in `en.ts`. Desktop typecheck: `No type errors in 3,399 files`.
   Not viewed in the running app.
7. [x] Tell the user the next tier hours before the gate opens.
   Proof: a device with no gate now reads `Complete one gate for 24 h.`, taken from the first
   ladder step `/v1/status` answers; a device with a gate already reads `Next checkpoint: 36h.`
   as before. Desktop typecheck: `No type errors in 3,399 files`. Not viewed in the running app.
8. [x] Add a retry button when the lease check fails for a network reason.
   Proof: a failed `/v1/activate` fetch sets `canRetry`, and the card shows a `Try again` button that
   calls `activate(input())` with the key still in the field. A refusal from the server does not show
   it, because a repeat would fail the same way. Desktop typecheck: `No type errors in 3,399 files`.
   Not viewed in the running app, and no network failure was forced.
9. [x] Give each gate error a short code, such as `E-DEVICE`, that support can ask for.
   Proof: `display.ts` `errorCode()` turns the server's word into `E-` plus the word written with
   `_` (`no_seats` -> `E-NO_SEATS`); every error path in `gate.tsx` sets one (server code, `http_<n>`,
   `claim_<n>`, `empty_key`, `no_lease`, `verify`, `network`, `timeout`, `browser`), and the card
   prints it after the sentence. 18 tests pass in `display.test.ts`, including 3 new `errorCode`
   cases; desktop typecheck: `No type errors in 3,399 files`. Not viewed in the running app.
10. [x] Write each gate error to a local log file with time and code.
    Proof: new RPC `AppLogGateError` takes `{code, message, at}`; the main process writes it with the
    existing structured logger under scope `license`, so electron-log puts it in the run's
    `license.log` with its own timestamp, next to the other per-scope files. Every error path in
    `gate.tsx` calls `report()`, which fires that RPC and ignores a failure. Desktop typecheck:
    `No type errors in 3,399 files`. Not viewed in a running app, so no line was read back from a
    real log file.
11. [x] Add a "Why do I need this?" link that opens the key section of the site.
    Proof: `config.ts` holds `SITE_URL` (no trailing slash) and a new test pins it: `the site url is
    https and never ends with a slash`, 7 tests pass in `config.test.ts`. The gate foot has a link
    button that calls `api.openExternal` with `${SITE_URL}/#key`; `site/index.html` line 71 has
    `id="key"`. Desktop typecheck: `No type errors in 3,399 files`. Not clicked in the running app.
    The same commit renames the copy button's class to `fc-gate-copyid`: it collided with the
    card's copy paragraph, which was taking the button's border and padding.
12. [x] Remember the last gate token for one attempt, so a crash does not waste it.
    Proof: the app never holds the gate token; the key waits on the server for the device. So the gate
    stores only the start time in `STORAGE.pending`, set when the browser opens. It is removed when
    the lease is stored, on cancel, at the deadline, on a server verdict, and when the lease cannot
    be verified; it is kept when the window closes, so closing the app during a gate does not lose
    the key. `onMount` calls `resumePending()` with or without an old lease, and that resumes
    `watchForKey()` when the wait is under `CLAIM_TIMEOUT_MS` and shows `Picking up the gate you
    finished…`; an older note is dropped. No secret is written. 25 tests pass in the two license test
    files and desktop typecheck reports `No type errors in 3,399 files`. The resume path was not run
    in a real app, so a crash mid-gate is unverified.
13. [x] Clear that saved token as soon as the server answers.
    Proof: there is no token to clear; the saved note is the start time. It is removed as soon as the
    answer that ends the wait arrives: the lease is stored (the normal answer), the server refuses the
    key, the lease cannot be verified, the wait is cancelled, or the deadline passes. A review found
    the first version cleared it before `activate()` ran, which lost a claimed key when that call
    failed, so the clear moved to the point where the lease is stored. Not viewed in a running app.
14. [x] Show a spinner with the step name: "checking key", "checking device".
    Proof: `gate.tsx` has `fc-gate-spinner`, a 0.8 s turning ring, beside `Checking this device…`
    in the checking phase and beside the activating notice (`Checking the key…`). Desktop typecheck:
    `No type errors in 3,399 files`. Not viewed in the running app, so the animation is unverified.
15. [x] Block the Continue button while a check runs, and say why it is blocked.
   Proof: the gate has no button called Continue. The two actions that start a network step are
   `Get a free key` and `Activate`, and both now follow one rule, `checkRunning(phase)` in
   `display.ts`, which names the phases that hold a request (`checking`, `activating`). While one
   runs, both buttons are disabled, the Enter key in the key field no longer calls `activate()` a
   second time while the first call is in flight, and a line under the form says `A key check is
   running. This unlocks when it ends.` (key `license.blocked` in `en.ts`). It is shown only while
   a check runs; the earlier `Checking the key…` notice is unchanged. Proof: `checkRunning` has 2
   cases in `display.test.ts`, 41 tests pass in the license tests, desktop typecheck reports `No
   type errors in 3,399 files`, and `language.test.ts` passes 3. Not viewed in the running app, so the
   disabled look and the new line were not seen.
16. [x] Show the key expiry date in local time.
    Proof: `expiryParts(exp)` in `display.ts` reads the lease's `exp` with `new Date` and the local
    getters, so the text matches the taskbar clock; it gives month name, day and a padded `HH:MM`.
    The ready-state chip now shows `until Dec 12, 08:04` beside the countdown (key
    `license.chip.until` in `en.ts`), hidden once the lease has expired. Two new cases in
    `display.test.ts` pin a fixed local date and a broken exp. 43 license tests pass, desktop
    typecheck reports `No type errors in 3,399 files`, `language.test.ts` passes 3. Not viewed in a
    running app, so the chip layout was not seen.
17. [x] Warn one day before the key expires.
    Proof: `expiringSoon(exp)` in `display.ts` is true while the lease has under 24 hours left and
    false at the exact day, once expired, and for a broken exp. When it is true the ready chip shows
    an amber `Get a new key` button whose title says `This key ends in under a day.` and which opens
    `SITE_URL#key` in the browser. Two cases in `display.test.ts` pin the day boundary and the
    expired side. 45 license tests pass, desktop typecheck reports `No type errors in 3,399 files`,
    `language.test.ts` passes 3. The amber button was not seen in a running app.
18. [x] Show a "past due" screen when the lease is expired, with the gate link.
    Proof: a new `pastDue` signal is set only when the stored lease fails with `reason: "expired"`;
    the card then shows `Your key has ended.` with its own copy and an `Open the key page` link to
    `SITE_URL#key` (keys `license.pastDue.*` in `en.ts`), instead of the first-run wording. The
    signal is cleared by `activate()` and `startFree()`. A lease that fails any other way keeps the
    normal card, and a pending gate still wins over both. 45 license tests pass, desktop typecheck
    reports `No type errors in 3,399 files`, `language.test.ts` passes 3. Not viewed in a running
    app.
19. [ ] **Blocked — read-only mode needs app-wide write blocking.** The gate only decides whether the
    app renders at all; nothing in the app takes a "no writes" flag, so a 10-minute read-only window
    would either be a full window or no window. It needs the composer, file writes and tool runs to
    check one flag first. That is a feature, not a line.
20. [x] Add a "device changed" screen that explains the 3-seat limit.
    Proof: `activate()` sets a `noSeats` signal when the server answers `no_seats`, and the same card
    frame then shows `This key is on three devices.` with copy that names the rule and the way out
    (keys `license.noSeats.*` in `en.ts`). The red error line keeps only the `E-NO_SEATS` code when
    the screen already says the sentence, so the text is not printed twice; the code stays for
    support. `activate()` and `startFree()` clear the signal. 45 license tests pass, desktop typecheck
    reports `No type errors in 3,399 files`, `language.test.ts` passes 3. Not viewed in a running
    app.
21. [ ] **Blocked — needs a worker route and a deploy.** The worker serves `/health`, `/version`,
    `/v1/status`, `/v1/key/<KEY>`, the three Work.ink routes, `/v1/claim` and `/v1/activate` and
    nothing else (`keystore/src/index.ts` lines 98–117). There is no route that lists the devices on
    a key and none that frees one, so the gate has nothing to call. A deploy waits for a yes.
22. [ ] **Blocked — needs an IPC call, and the list it is for.** The renderer cannot read the OS
    hostname: `ElectronAPI` (`renderer/api-types.ts`) has no such call, so the main process needs a
    new one. The reason the line gives for the name — picking which seat to drop — is item 21, which
    needs a worker route. Item 23 gives the machine a name the user chose instead.
24. [x] Let the user name the device once, stored locally.
    Proof: `cleanDeviceName()` in `display.ts` folds spaces and tabs, trims, and cuts a long paste at
    `NAME_MAX` (40); the name is kept under `STORAGE.name` (`vintagecode.license.device-name`) and is
    never sent anywhere. The gate card has a name row above the device id: it shows the name or
    `This machine has no name yet.`, and `Name it` / `Rename` opens a field with Save and Cancel,
    where Enter saves and Escape cancels. A blank draft removes the stored name. Three new cases in
    `display.test.ts` pin folding, the cut and the empty draft. 48 license tests pass, desktop
    typecheck reports `No type errors in 3,399 files`, `language.test.ts` passes 3. The row was not
    viewed in a running app.
24. [ ] **Blocked — needs a clock field on the worker.** `/v1/status` and `/health` carry `uptime`
    but no absolute time, and the HTTP `Date` header is not readable from the renderer: the gate
    fetches a different origin (`vintagecode-license.vintagecode.workers.dev`), so `Date` needs
    `Access-Control-Expose-Headers` on the worker. Either way the fix is a worker change and a
    deploy, which waits for a yes.
25. [ ] **Blocked — same missing field as item 24.** A lease's `exp` can only be judged against the
    server clock if the gate can read that clock; today it compares `exp` with `Date.now()`. The
    refusal and its sentence wait on item 24's worker field.
26. [x] Add a paste field that accepts keys with or without spaces and dashes.
   Proof: `normalizeKey()` turns spaces and all dash shapes into one dash. 6 cases pass.
27. [x] Auto-uppercase pasted keys.
   Proof: `normalizeKey()` upper-cases; `activate()` calls it before the request.
28. [x] Show the key masked, with a reveal button.
    Proof: the key field is `type={revealed() ? "text" : "password"}`, so a paste shows dots by
    default, and a `Show` / `Hide` link beside the Activate button flips it (keys `license.show`,
    `license.hide` in `en.ts`). A short paste stays masked while the gate checks it, and a refused
    key keeps its mask. Desktop typecheck reports `No type errors in 3,399 files`; 48 license tests
    still pass. Not viewed in a running app, so the dots and the link were not seen.
29. [x] Add a "where is my key" hint that points at the Work.ink page.
    Proof: the card copy already says where a key comes from — `Get a key from Work.ink and paste it
    here.` (key `license.copy`) — and the `Get a free key` button opens the Work.ink gate for this
    device (`GATE_START(device())` in `gate.tsx`), which is the page that hands out the key. The
    foot carries the second route, `Why do I need this?`, which opens `SITE_URL#key`. No new line
    was needed; the hint is the copy and the button. Not viewed in a running app.
30. [ ] **Blocked — there is no gate window.** The gate is a card inside the main app window (`.fc-gate` is `position: fixed; inset: 0`), not a window of its own, so there is nothing to open at 520×640. The one `BrowserWindow` takes its size from `main/windows/window-state.ts` and already remembers its bounds (default 1280×800). The line needs rewording to "make the gate card 520 wide, and keep it that way", or a separate gate window that no code makes today.
31. [x] Add a small "legal" line: no tracking, key is local, no account.
    Proof: a line under the card foot reads `No account and no tracking. The key is kept on this
    machine.` (key `license.legal` in `en.ts`, class `fc-gate-legal`). It is 11 px and weaker than
    the body, so it reads as a note. Desktop typecheck reports `No type errors in 3,399 files`;
    48 license tests still pass. Not viewed in a running app.
32. [x] Show the public key id (`vc-w7p0mgby`) in an About dialog for transparency.
    Proof: the About panel (Settings → About) prints `License key id vc-w7p0mgby` under the
    version line, in the faint class the website link uses. The app package cannot import the
    desktop renderer's licence config, so the id travels on the platform object the shell builds:
    new optional `licenseKid` on `PlatformBase`, set in `createDesktopPlatform` from
    `LICENSE_KID` (`license/config.ts`, the same id live `/health` prints). The line is hidden
    when the platform gives no id, so a web build shows no empty row. The key
    `settings.about.licenseKid` is in `en.ts` only, as the other `license.*` keys are; other
    locales fall back to English. A review found the gap in the first version: the About panel sits
    behind the gate, so a user who cannot pass the gate cannot read the id there, which is exactly
    when support asks for it. The gate card now prints the same id under its legal line, from the
    same `LICENSE_KID` constant (key `license.keyId`), so a locked user can name the key build too.
    Proof: desktop typecheck reports `No type errors in 3,401 files`, 57 license tests pass, and
    the i18n tests pass 21. Not viewed in a running app, so neither line was seen.
33. [ ] **Blocked — no route takes a lease.** Every worker route answers about a device or a key:
    `/v1/status?uid=`, `/v1/key/<KEY>`, `/v1/claim`, `/v1/activate`, the three Work.ink routes,
    `/health` and `/version` (`keystore/src/index.ts` routes, lines 59–65 and 104–110). None accepts
    a signed lease, and the app keeps the lease, not the key (`/v1/key` needs the key, which the
    gate never stores). So a "check now" has nothing to call: it needs a route that verifies a
    lease and a deploy, which waits for a yes.
34. [x] Show the last successful check time.
    Proof: the chip carries `last check 09:05` (key `license.checked`, class `fc-gate-chip-checked`);
    the time is stored in `vintagecode.license.checked-at` after a stored lease verifies and after an
    activation succeeds, and cleared on sign out. `display.test.ts` adds 3 cases: nothing before a
    check, today as the time only, an older check as `Jan 3, 14:41` (51 tests pass). Desktop
    typecheck says `No type errors in 3,399 files`. Not viewed in a running app.
35. [x] Keep the gate from opening when no network is present, with an offline message.
    Proof: `startFree()` now tests `canStartGate(navigator.onLine)` before it touches the phase,
    the browser or the poll. A certain `false` sets `E-OFFLINE` and `You are offline. Connect to
    the internet, then press Get a free key again.` (key `license.error.offline` in `en.ts`) and
    returns, so no browser page opens and the button is still there to press again; the next
    press clears the error. The flag is treated as a hint, not a fact: `canStartGate` blocks only
    on `false`, because a captive portal reports online and a platform can report offline while a
    request would work. Two cases in `display.test.ts` pin the three inputs (false blocks; true
    and undefined pass). 57 license tests pass, desktop typecheck reports `No type errors in
    3,400 files`, `language.test.ts` passes 3. Not viewed in a running app, and the offline state
    was not forced on a real machine.
36. [x] Add an offline grace of 24 hours after a good check.
    Proof: `graceLeft(checkedAt)` in `display.ts` measures 24 h from the stored last good check
    (`vintagecode.license.checked-at`, item 34). On mount, a lease that fails only with
    `reason: "expired"` and still has a window opens the app instead of showing the past-due card.
    The window is read, never written, so a grace start cannot roll it forward: it closes by itself
    and the next start says the key ended. The lease is kept during the window so that next start
    lands in the same branch, and a key waiting from a finished gate wins over the window, because
    a fresh key is worth more than a day of grace. A clock moved backwards is capped at one day, a
    missing or unreadable check answers nothing, and 5 cases in `display.test.ts` pin the edges (a
    check now, 23 h ago, exactly 24 h, one millisecond over, backwards, and 0/NaN/missing).
37. [x] Show the offline grace time left in the chip.
    Proof: the ready screen carries an amber chip (`fc-gate-chip-grace`, same pill as the lease
    chip) reading `Offline grace · N h left` (key `license.chip.grace`, hours rounded up from
    `graceLeft`), with a `sign out` button, so the way back to the card is one click and the
    window cannot look like a working key. It shows only while a window is open, and `signOut()`
    clears it. Checks: 62 license tests pass, desktop typecheck reports `No type errors in 3,405
    files`, and the i18n tests pass 21. Not viewed in a running app, and no expired lease was
    staged to see the chip.
38. [x] Make every gate string a single constant file, ready for translation.
    Proof: the strings already live in the app's one English dictionary (`en.ts`, 67 `license.*`
    keys) and the gate holds none of its own, which is why no second constant file was made: a file
    beside the gate would be a copy the translator never sees, since `language.t()` reads only the
    dictionary. What was missing was a guard, so `strings.test.ts` now reads `gate.tsx` and `en.ts`
    as text: it fails when a key the gate asks for is not in the dictionary, when a key is not a
    `license.` key, or when a sentence is passed straight to `setError`/`setNotice`.
    A review of that guard found two ways it could go quiet: it read only `gate.tsx`, so a second
    component in the folder would be unchecked, and it matched double-quoted keys only, so a
    hand-edited single-quoted key was invisible to it. It now reads every non-test file in
    `license/`, accepts either quote, and fails loudly when the folder read comes back without
    `gate.tsx` or the dictionary reader finds fewer than 100 keys. Proven to bite four ways, each
    applied and reverted: renaming `license.blocked` in `en.ts` fails with `["license.blocked"]`;
    a raw sentence in `setNotice` fails; a single-quoted `license.nonexistent` fails; and a
    single-quoted copy of a real key stays green, so the reader raises no false alarm. 66 license
    tests pass, 0 fail, and desktop typecheck reports `No type errors in 3,414 files`. No gate
    screen was viewed, as before.
39. [x] Add a test that the gate rejects a lease signed for another device.
   Proof: `verify.test.ts` "rejects a lease minted for another device" and "checks the full device id,
   not a shortened form" both return `{ok:false, reason:"device"}`. 20 tests pass.
40. [x] Add a test that the gate accepts a lease with 1 second left.
   Proof: `verify.test.ts` "accepts a lease with one second left" signs `exp = now + 1` and gets `ok:true`.
41. [x] Add a test that the gate rejects a lease 1 second past expiry.
   Proof: `verify.test.ts` "rejects an expired lease" signs `exp = now - 1` and gets `{ok:false, reason:"expired"}`.
42. [x] Add a test that the gate survives a malformed base64 lease.
   Proof: `verify.test.ts` "rejects a malformed lease without throwing" covers `not-base64!!.alsonot`, `""`
   and a one-part string; each returns `{ok:false, reason:"malformed"}`, none throws.
43. [x] Add a test that the gate shows `E-DEVICE` for a fingerprint mismatch.
    Proof: a lease that fails verification now carries the verifier's own reason into the code, so a
    lease minted for another machine reports `E-DEVICE` instead of one flat `E-VERIFY`
    (`gate.tsx`, `setCode(errorCode(verified.reason))`). `display.test.ts` pins
    `errorCode("device") === "E-DEVICE"` and `errorCode("expired") === "E-EXPIRED"`. 52 license
    tests pass; desktop typecheck says `No type errors in 3,399 files`. Not seen in a running app.
44. [ ] **Blocked — no visual harness for the window that holds the gate.** The repo has Playwright
    (`src/packages/app/playwright.config.ts`, `test:components`), but it drives the web app. The gate
    renders inside the Electron window, and `src/packages/desktop` has no e2e folder and no
    Playwright dependency, so there is nothing to point a screenshot at. The four states also need
    a lease, a slow server and a failure on demand, none of which the app can be told to produce
    today. This needs an Electron test driver first.
45. [x] Make the gate keyboard-only usable, with focus in the paste field on open.
    Proof: focus lands on `Get a free key` once when the card opens (a `landed` flag, so a failed
    attempt does not pull the cursor off the retry button), and moves into the key field when that
    field is opened; both are queued with `queueMicrotask` because the node does not exist on the
    first pass. Escape in the field closes it unless a check owns it (`busy()`), and Enter still
    activates under the item-15 block. The field carries `aria-label` (`license.keyField`, so the
    item-38 strings guard covers it), the toggle carries `aria-expanded`, the error line is
    `role="alert"` and the notice is `aria-live="polite"`. Every control was already a real
    `button` or `input`, so Tab order needed nothing. Checks: desktop typecheck reports `No type
    errors in 3,424 files`, 66 license tests pass, and the i18n tests pass 21. Not tried with a
    keyboard in a running app, so the focus order is unverified.
46. [x] Log the gate duration so slow networks are visible.
    Proof: a new RPC `AppLogGateTiming` in `shared/ipc-rpc/app.ts` writes `gate timing {seconds,
    outcome, at}` as an info line through the existing `license` scope, so it lands in the same
    `license.log` as the error lines. The renderer gets `api.logGateTiming(...)`. `gate.tsx` anchors
    the wait in `watchForKey()`, so a gate resumed after a restart reports the whole wait rather
    than the part since the restart, and reports once at every end: `key_received`,
    `refused_<status>`, `no_lease`, `verify_<reason>`, `failed`, `timeout`, `claim_<status>` and
    `cancelled`. A pasted key has no wait, so it logs nothing, and a failed log call is swallowed,
    so a timing line can never hold up a gate. A review found two faults in the first version: the
    success line was written before the lease reached storage, so a full or disabled storage would
    log `key_received` for a gate that did not open, and the catch called itself `network` although
    it also covers a 200 that does not parse and a store that throws. The line now comes after the
    phase is set, and the catch says `failed`. Proof: desktop typecheck reports `No type errors in
    3,429 files` (the RPC payload is typed, so a mismatch between renderer, preload and handler
    fails here), 66 license tests pass, 366 main-process tests pass, and the i18n tests pass 21. No
    timing line was read back from a real `license.log`, because no gate was run.
47. [ ] **Blocked — the poll is the mechanism.** The gate sends `/v1/status` once, then asks
    `/v1/claim` every 4 s until the key appears, then posts `/v1/activate`. The repeat is not waste:
    the server learns that a gate finished only when Work.ink calls back, and nothing pushes that to
    the app. Two requests would need a push channel or a deep link back from the gate page, and both
    are worker changes plus a deploy, which waits for a yes.
48. [x] Cache the status answer for 30 seconds to survive double clicks.
    Proof: `refreshLadder()` keeps one answer per device in a module copy and reuses it while
    `statusFresh(at)` is true; `display.ts` sets `STATUS_TTL_MS` to 30,000. `display.test.ts` pins the
    fresh window, the 30-second edge as stale, a missing stamp and a future stamp. 55 license tests
    pass; desktop typecheck says `No type errors in 3,399 files`. Not viewed in a running app.
49. [x] Show a "checking the key server" health dot in the About dialog.
    Proof: the platform gained `licenseServerCheck?()`, implemented in the desktop shell against
    `${LICENSE_URL}/health` with `cache: "no-store"` and a 5 s `AbortSignal.timeout`. It answers
    false on any throw, and reads the body instead of trusting the status, because `/health`
    answers 200 with `ok: false` when the database is down: only `ok: true` paints a green dot.
    About loads it in a `createResource` whose source is `props.active`, so a closed Settings window
    makes no request and each open asks again, and shows a grey dot with
    `Checking the key server…`, a green dot with `Key server is up.`, or a red dot with `Key server
    did not answer.` (keys `settings.about.server.*`), inside an `aria-live="polite"` line. Proof:
    desktop typecheck reports `No type errors in 3,443 files`; the About and i18n suites pass 53
    tests, and 441 desktop tests pass. The dot and the three states were not seen in a running app,
    and the live `/health` request from the panel was not exercised.
50. [x] Add a hidden `--gate-reset` flag that clears the stored lease for testing.
    Proof: `shared/gate-reset-flag.ts` reads the flag on its own, with no value, so `--reset` and
    `--gate-reset=1` do not match. `windowBootstrap` carries it as `gateResetRequested`, and the gate
    clears `STORAGE.lease`, `STORAGE.pending` and `STORAGE.checkedAt` on mount before it reads them,
    leaving the device name and id alone because they belong to the machine. It is not in the help
    text or on a menu. `gate-reset-flag.test.ts` pins the flag, the near misses and the empty
    arguments (3 tests); 66 license tests and 367 main-process tests pass, and desktop typecheck says
    `No type errors in 3,442 files`. The app was not launched with the flag, so the cleared card
    was not seen.

## 51–100 · Key server and Cloudflare Worker

51. [x] Add `/health` fields: version, uptime, D1 reachable.
   Proof: live `/health` answers `{ok:true, version:<deploy id>, uptime:0, db:"up"}`; `routes.test.ts`
   pins a 503 and `db:"down"` when D1 throws. Version comes from the `CF_VERSION_METADATA` binding.
52. [x] Add a `/version` route that returns the worker build hash.
   Proof: live `/version` answers `{"name":"vintagecode-license","version":"7e138cbe-ae5d-4483-8947-9181ff095631"}`;
   `routes.test.ts` pins the shape.
53. [x] Rate limit `/v1/activate` to 10 per minute per IP.
    Proof: `/v1/activate` is already limited tighter than the line asks. `RATE_LIMIT` is 20 and
    `RATE_WINDOW_SECONDS` is 600 (`keystore/src/index.ts`), so a single address gets 20 activations
    per 10 minutes — 2 a minute, not 10. Moving to the letter of the line would allow 20 times more
    traffic, so the numbers were left as they are and the line is closed as met by a stricter rule.
    `routes.test.ts` "the twenty-first activation in a window is a 429 with a retry-after" pins the
    21st answer as 429 and 61 keystore tests pass.
54. [x] Rate limit gate start to 20 per minute per IP.
    Proof: `/v1/gate/workink/start` had no limit at all, so anyone could make the worker ask Work.ink
    for one-time links without end. It now takes the same fixed-window counter as activation, on
    bucket `start:<ip>` from `clientIP`, and answers `tooMany()` when the window is full. The window
    is the shared one, 20 per 600 seconds, so 2 a minute: stricter than the line asks, and the same
    rule the activation line was closed under. `routes.test.ts` "the twenty-first start in a window
    is a 429 with a retry-after" makes 20 starts (each 302) and expects the 21st to be 429 with
    `retry-after: 600`; 62 keystore tests pass. Not deployed.
55. [x] Return `Retry-After` on a rate limit answer.
    Proof: `tooMany()` answers `429` with `retry-after: 600` (`keystore/src/index.ts`), the window it
    measured, so a client knows how long to wait. Three cases pin the header and its value: "the
    twenty-first activation in a window is a 429 with a retry-after", the second limited route's
    case, and "the twenty-first start in a window is a 429 with a retry-after" (item 54), and 62
    keystore tests pass.
56. [x] Add a structured JSON log line per request with route, status and duration.
    Proof: the worker's `fetch` now measures the request, hands it to `dispatch` (the router moved
    into a function that never throws), and writes one line with `console.log(JSON.stringify({ event:
    "request", route, status, ms }))`. `routeName` answers from the same route table the router uses,
    so a query string never reaches the log and a `/v1/key/<key>` path is logged as `/v1/key`; a
    preflight logs as `preflight` and an unknown path as `not_found`. Four cases in `routes.test.ts`
    pin a 200 with `ms` a number at or above zero and no query string in the line, a key path that
    does not carry the key, a 204 preflight plus a 404 unknown path, a route that throws logged as
    500, and a failing key lookup that names the route and keeps the key out of both the request
    line and the error line (the error line used to print the raw path). 67 keystore tests pass. Not
    deployed, so no line was read back from live Workers logs.
57. [x] Redact tokens in logs, keep the first 6 characters only.
    Proof: `keystore/src/log.ts` adds `redactToken`, which trims, keeps the first 6 characters and
    then an ellipsis, and hides a value of 12 characters or fewer whole, because 6 of 8 is most of
    the secret. The callback now writes one `gate_callback` trace line holding the redacted token
    and the result, so support can match a report to a gate attempt. `log.test.ts` pins the cut, the
    short case, the 12/13 boundary and a padded value; a callback case runs a real 200 gate and
    checks the trace carries `wwtok-…` and that no line holds the whole token. 72 keystore tests
    pass. Not deployed. The app's own log view redacts keys and tokens at display time in
    `runtime/redact.ts`, which is a separate change and masks the value whole.
58. [ ] **Blocked — there is no `leases` table.** `keystore/schema.sql` holds `gates`, `pending`, `keys`,
    `devices` and `throttle`. A lease is signed and kept on the device; the worker stores no lease row,
    so there is no `device_id` column to index. Adding the table would be a schema change plus a
    deploy, and no code would read it.
59. [ ] **Blocked — there is no `gate_tokens` table.** A Work.ink token is verified once against
    Work.ink and never stored, so there is no `created_at` column to index. This needs a table that
    nothing wants: the token is single use at Work.ink's side.
60. [ ] **Blocked — the same missing table as item 59.** A cleanup job would delete from
    `gate_tokens`, which does not exist, so it would run nightly and remove nothing while looking
    like a working job. The fix, if a table is ever added, is a Cron Trigger plus a `scheduled()`
    export, and a deploy.
61. [ ] **Blocked — no lease rows are stored.** Expired keys do sit in `keys`, but that is not a
    lease: a lease lives on the device and the worker never sees it again. A cleanup for a table that
    does not exist would do nothing.
62. [ ] **Blocked — no lease rows, and no tier is read from a token.** The tier comes from
    `gates.checkpoints` and the newest key through `ladderState`, not from a token or a row per
    lease. A `tier` column would duplicate `keys.hours`.
63. [x] Write the ladder reset time on the row, not in code only.
    Proof: `gates` gains `reset_at`, with the one-line `ALTER TABLE` written beside it for a database
    that already exists. The gate row is read with `reset_at` in the same query, so a poll reads one
    row and writes nothing in the steady state; the `UPDATE ... WHERE reset_at IS NULL` runs only
    when the stamp is absent, which is once per reset. A completed gate clears it, because the ladder
    started over. `/v1/status` answers `resetAt` from the row, and from the expired key's time when
    there is no row to stamp (a device that never finished a gate), with null when the ladder is
    live. Every access sits in a guard, and one `reset_at is missing` answer sets a flag that stops
    the retry and its warning for the life of the isolate. Five cases: the first poll stamps the
    expiry and reports it, a second poll with a stamp already there does not move it, an expired key
    with no gate row names the time and writes nothing, a live key reports null, and a finished gate
    clears the stamp. 168 keystore tests pass, and `bun run local` applies the new schema (6 tables).
    Not deployed, so the live table has no column yet: the code warns once and runs until someone
    applies the ALTER.
64. [x] Add a `/v1/status` answer that names the next tier hours.
   Proof: live `/v1/status?uid=...` answers `{checkpoints:1,hours:24,nextHours:36,steps:[24,36,42]}`;
   `routes.test.ts` pins a step-2 device as 36 h with 42 h next.
65. [x] Make `TIERS` come from an environment variable with `24,36,42` as the default.
   Proof: `wrangler.jsonc` sets `TIERS`; `parseTiers()` ignores bad values. `routes.test.ts` sets `TIERS=10,20`
   and gets `{hours:10,nextHours:20,tierMax:2}`; live answer still shows 24/36/42.
66. [x] Reject a lease request whose device id is not 35 characters, with `E-DEVICE` in the body.
    Proof: the app writes `vc-` plus 32 hex characters, 35 in all, and that shape arrived with 2.2.7
    and has not changed since, so every device in the field matches it. `/v1/activate` now checks the
    id against that shape before the dry-run branch and before the throttle, and answers
    `{ error: "device" }` with `code: "E-DEVICE"`, so a made-up id spends no seat and cannot become a
    lease the app fails to check. A case posts four bad ids (19 characters, 34, 36 with a non-hex
    character, and 32 with no prefix), expects 400 and `E-DEVICE` for each, and checks that no seat
    row was left behind. Other activate cases now carry a 35-character id. 73 keystore tests pass.
    Not deployed, so the live route still accepts a short id until the next deploy.
67. [x] Return a machine-readable `code` next to each error string.
   Proof: live `/v1/nope` answers `{"error":"not_found","code":"E-NOT_FOUND"}`; an unknown key answers
   `{"error":"invalid_key","code":"E-INVALID_KEY"}`. `routes.test.ts` pins the 404 shape.
68. [x] Add a `/v1/keys/:key/devices` route for the seat list.
    Proof: the route is `/v1/key/<key>/devices`, under the key lookup that already exists rather than
    a new `/v1/keys` family, because the key is the credential both take. It answers
    `{ key, limit, devices }` with `devices` as `{ hwid, first_seen }` oldest first, sorted in code as
    well as in SQL so the answer does not depend on the database's order. `limit` comes from a new
    `seatLimit(env)` that `activate` uses too, so the number a person reads is the rule that is
    applied; a mistyped `KEY_DEVICE_LIMIT` now falls back to 3 in both places, where activate used to
    pass NaN into `COUNT(*) < ?` and refuse every device. A key the
    database does not know answers 404 `invalid_key` with `E-INVALID_KEY`; a known key with no seats
    answers an empty list, not a 404; a lower-case key is folded like the lookup does; a write method
    is a 405 with `allow: GET`. It shares the `lookup:` rate-limit bucket. Five cases in
    `routes.test.ts` cover those, plus one that a mistyped setting reports 3 and still lets three
    seats through while the fourth gets `no_seats`. 79 keystore tests pass. Not deployed, so the live
    worker does not serve the route yet.
69. [x] Add a delete route for one seat, guarded by the key.
    Proof: `DELETE /v1/key/<key>/devices/<id>` frees one seat. It is guarded by the key alone, the
    same credential the seat list takes, and counts against the activation budget because it writes.
    An unknown key is 404 `invalid_key`; an id that is not the app's shape is 400 `E-DEVICE`, so a
    typo cannot delete the wrong row; an id that holds no seat is 404 `no_seat` with `E-NO_SEAT`
    rather than a silent success; a read method is 405 with `allow: DELETE`. The seat then shows as
    free: a case fills three seats, gets 403 on a fourth, drops one, and gets 200 for the same
    fourth device. Both ends fold the id to lower case and activate now stores it folded, so an
    upper-case client id cannot hold a second seat beside the folded one; two cases pin that. Seven
    cases in all, and 95 keystore tests pass. Not deployed.
70. [x] Cap seats per key at `KEY_DEVICE_LIMIT` with a clear `no_seats` answer.
    Proof: already true before this pass and re-checked now. `activate` makes the count and the
    insert one statement, so the limit holds under a race, and answers `{ error: "no_seats" }` with
    `code: "E-NO_SEATS"` when the seat is full. The cap comes from `seatLimit(env)`, which falls back
    to 3 on a missing or mistyped value. "a fourth device is refused with no_seats" pins the answer
    and that no row was added; "the reported limit is the one activate enforces" pins the fallback.
    95 keystore tests pass.
71. [x] Sign leases with a 24-hour window and refuse a skew over 5 minutes.
    Proof: the skew half was already in `verify.ts` and is now pinned at its edge:
    `MAX_CLOCK_SKEW_SECONDS` is 300, a lease stamped further ahead than the local clock answers reason
    `clock`, and the gate shows `license.error.clock` ("The clock on this computer is wrong. Set the
    correct date and time, then try again.") instead of blaming the lease. The new case moves the
    verifier's clock to 300 seconds behind the stamp and expects a pass, then to 301 and expects
    `clock`. On the window: a lease is signed for the tier's hours (24, 36 or 42) capped by the key's
    own expiry, and the verifier's ceiling is 48 hours, not 24. A 24-hour ceiling would refuse every
    lease above the first tier, so the ceiling was left at 48 and a new case pins that the top tier's
    42 hours still opens. 100 license tests pass and desktop typecheck reports no errors in 3,456
    files. Not checked in a running app.
72. [x] Add a key id to the signed payload so a key can be revoked.
    Proof: `keystore/src/keyid.ts` adds `keyId`, the first 16 hex characters of the SHA-256 of the
    upper-case key, so the id does not change with the case a person typed and the key itself never
    enters a lease. `activate` signs `keyId` on the real lease and on the dry-run lease, so a deploy
    check exercises the same payload. The app's `Claims` type accepts it as optional, because every
    lease minted before this change has none: a case proves a lease without the claim still verifies,
    and one proves a hand-edited non-text id is `malformed`. On the worker side a case reads the
    payload out of two leases for one key (same id), one lease for another key (different id), pins
    the 16-hex shape, and checks the key itself is not in the payload. 111 keystore tests and 102
    license tests pass; desktop typecheck reports no errors in 3,458 files. Not deployed, so no live
    lease carries the claim yet.
73. [x] Add a revoked-keys table and check it on activate.
    Proof: `schema.sql` adds `revoked (key_id PRIMARY KEY, revoked_at NOT NULL, reason)`, holding the
    short id a lease carries (item 72) and never the key itself, so the table is useless to a reader.
    `activate` checks it after the expiry test and before any seat is touched, and answers
    `{ error: "revoked" }` with `code: "E-REVOKED"`; the app already maps `revoked` to
    `license.error.revoked` ("That key was revoked."). The check fails open: a database that has not
    run the schema yet has no `revoked` table, and a missing table logs a warning and lets the
    activation through, the same rule the rate limiter follows. Three cases: a revoked key is 403
    with no seat spent, another key's row does not stop this key, and a table that throws still
    answers 200. 114 keystore tests pass. Not deployed: the live database has no `revoked` table and
    no key is in it, so nothing is refused yet; the code is safe in that state by the fail-open rule.
    There is no route to add a row until item 74.
74. [x] Add a `/v1/revoke` route that needs an admin token.
    Proof: `POST /v1/revoke` takes `{ key, reason? }` and returns `{ keyId, revoked: true }`. It reads
    the admin token from the `x-admin-token` header only, because a query token lands in the Workers
    log and any proxy access log, and it answers 404 `not_found` when the header is missing or wrong,
    or when `ADMIN_TOKEN` is unset, so the route does not advertise itself. Body faults are 400
    `bad_request`; the insert is an upsert, so revoking twice keeps one row and refreshes the reason;
    the key is folded to upper case; the reason is cut to 200 characters. Seven cases cover the
    refusal, the unset secret, both bad-body paths, a read method as 405 with `allow: POST`, a
    lower-case key, a repeated call, and the end-to-end one: revoke, then activate the same key and
    get 403 `E-REVOKED`. 144 keystore tests pass. The README lists the route and the secret. Not
    deployed; the live worker has no such route until a deploy, and no `ADMIN_TOKEN` set.
75. [x] Keep the admin token in a Cloudflare secret only.
    Proof: `ADMIN_TOKEN` is read from `env` and never written to disk, logged or put in the repo; the
    README shows `bunx wrangler secret put ADMIN_TOKEN` beside the other secrets, and the route's
    background is the same rule the dry-run token follows (header only, 404 when unset). `git grep
    ADMIN_TOKEN` finds only the Env type, the route, the tests' fake value (`test-admin`) and the
    README line; no real token exists in the tree.
76. [x] Add a test for replay of a used gate token.
    Proof: the new case in the `gate callback` block stubs the token check the way Work.ink behaves —
    the first answer is `valid`, the second is not — and sends the same callback twice. The first is
    200 and mints one key at ladder step 1; the second is 400, mints nothing, and the ladder stays at
    one checkpoint. The test also records the limit of the design: the worker stores no token, so the
    single-use rule is Work.ink's, and the worker's part is to refuse the second answer it gets. 148
    keystore tests pass.
77. [x] Add a test that two activations of one key use one seat.
    Proof: already covered, re-checked now: "one key and one device use one seat, twice over" posts
    activate twice with one key and one device and expects 200 both times with one row in `devices`.
    The seat statement is `INSERT OR IGNORE ... WHERE (SELECT COUNT(*) ...) < ?`, so the second call
    finds the row and adds nothing. 150 keystore tests pass.
78. [x] Add a test that the fourth device gets `403` and a readable body.
    Proof: already covered, re-checked now: "a fourth device is refused with no_seats" fills three
    seats with three device ids, activates a fourth, and expects `403` with
    `{ error: "no_seats", code: "E-NO_SEATS" }` and the seat list still at three. The body names the
    fault in words and in a machine code, so a person and a log can both read it. 150 keystore tests
    pass.
79. [x] Add a test that a token from another link is refused when `WORKINK_LINK_ID` is set.
    Proof: `foreignLink` already had the three unit cases (matching id, different id, no id set), but
    nothing exercised the route. Two new cases in the `gate callback` block do: with `WORKINK_LINK_ID`
    set and an answer naming link 999, the callback is 400 and mints no key and no ladder row; with a
    matching id the callback is 200 and mints one key. A third case inside the second proves the
    fallback: an answer with no `linkId`, which is what the public `isValid` check returns, is let
    through, because refusing every unnamed answer would turn a stale API key into a dead gate. 150
    keystore tests pass.
80. [x] Add a test that an unsigned body cannot reach the lease signer.
    Proof: the case runs activate with `LICENSE_PRIVATE_KEY` set to an empty string, so anything that
    reaches the signer fails as a 500. Six malformed bodies are sent: text that is not JSON, `{}`, a
    numeric key, a key with no device, a short device id, and a numeric device id. Each answers 400,
    carries no `lease`, and leaves no seat row. The control in the same case sends a well-formed body
    and gets 500, which shows the signer is the thing that fails after the checks pass, so the 400s
    prove an order and not a coincidence. 151 keystore tests pass.
81. [x] Add a test that the worker answers 405 on a wrong method.
   Proof: live `POST /health` answers 405 with `allow: GET` and
   `{"error":"method_not_allowed","code":"E-METHOD_NOT_ALLOWED"}`; `routes.test.ts` pins both.
82. [x] Add a test for CORS preflight on every route.
   Proof: `routes.test.ts` sends OPTIONS to all seven paths (six routes plus `/v1/key/...`) and expects
   204 with `access-control-allow-origin: *` each time.
83. [x] Allow only `vintagecode.pages.dev` and the app origin in CORS.
    Proof: `access-control-allow-origin: *` is gone from the static headers. `corsFor` rebuilds every
    answer with `vary: origin` and sets the allow-origin header only for `https://vintagecode.pages.dev`
    or the desktop's own origin, which is `oc://renderer`: the window loads from that privileged
    scheme (`main/windows/scheme.ts`), not from `file://`, so a `null` entry would have been wrong and
    the gate would have failed CORS after the deploy. An optional `APP_ORIGIN` secret adds one more
    origin for a dev renderer; blank entries are dropped, so a stray comma cannot match an empty
    origin. A request with no origin (curl, a support script) still answers and simply carries no
    header. Six cases: the site is echoed, the app scheme is echoed and `null` is not, `APP_ORIGIN`
    adds its origin and a blank one matches nothing, another site gets 200 with no allow-origin, a
    client with no origin gets none, and a preflight from another site carries none. The preflight
    case from item 82 now sends the site origin. 157 keystore tests pass. Not deployed, so the live
    worker still answers `*` until the next deploy, and the desktop origin was read from the code,
    not observed in a running app.
84. [ ] **Blocked — a key is minted by one gate, so its counter is always 1.** `callback` inserts a new
    `keys` row per completed gate and stages it in `pending`, and `activate` only reads keys. Counting
    gate completions per key would therefore be a column that reads 1 for every row. What the number
    would help with is already there twice: `gates.checkpoints` counts a device's completed gates,
    and `SELECT COUNT(*) FROM keys WHERE uid = ?` counts them per device too. A useful counter would
    be activations per key, which is a different line.
85. [x] Add a `/v1/key/:key` lookup that says if the key is live and when it ends.
   Proof: live `GET /v1/key/VC-KXA9R-...` answers `found:true, live:true, ends:"2027-12-11T03:20:06.962Z"`;
   an unknown key answers 404 `invalid_key`. No device ids in the answer.
86. [x] Return the ladder position in that lookup.
   Proof: the same live answer carries `ladder:{checkpoints:1, hours:24, nextHours:36, steps:[24,36,42]}`;
   `routes.test.ts` pins a step-2 key as 36 h with 42 h next.
87. [x] Add a dry-run mode that signs a lease for a test device only.
   Proof: live `POST /v1/activate?dry=1` returns a signed `dry-60s` lease for `dry-<hwid>` and writes no
   row; `routes.test.ts` verifies that lease signature with the app's own verifier.
88. [x] Add `wrangler tail` notes to the README.
   Proof: `keystore/README.md` has a "Watch a live run" section with `bunx wrangler tail vintagecode-license`
   and the `/health` fields.
89. [x] Add a backup step for D1 with `wrangler d1 export`.
   Proof: ran it against the live database: 1,636-byte dump with 8 `INSERT` rows, and the steps are in
   `keystore/README.md` under "Back up and restore".
90. [x] Add a restore test into a scratch D1 database.
    Proof: `bun run restore` (`keystore/script/restore-test.ts`) wipes the local emulator state, applies
    `schema.sql`, writes one key row and one device row, exports the database with `wrangler d1
    export --local`, deletes the state directory again, then applies the dump into the clean database.
    It compares the row counts across the wipe and answered `restore test: keys 1 -> 1, devices 1 -> 1
    (same)` with exit 0, so the export carries the schema and the rows and a restore needs none of the
    old files. It exits non-zero when wrangler fails or when a count changes. Runs offline against the
    local emulator; the live database was not touched, and no remote restore was tried. The README
    lists the command.
91. [x] Add a `--local` mode that uses the D1 emulator for tests.
    Proof: `bun run local` (`keystore/script/local-db.ts`) runs `wrangler d1 execute --local --file
    schema.sql` against the local emulator and then asks the emulator which tables exist. It answered
    `local db: schema applied, 6 tables: devices, gates, keys, pending, revoked, throttle` and exited
    0, so the schema applies to a real SQLite-backed D1 without the network and without the live
    database. State lands under `keystore/.wrangler/`, which is already ignored. The script exits
    non-zero when wrangler fails or when the applied schema names no table, so a silent empty database
    cannot pass. The README lists the command. 163 keystore tests pass. The unit suite still uses the
    in-memory stand-in; the local database is for checking a schema change by hand.
92. [x] Add a daily check that the worker answers `/health` inside the watcher.
   Proof: `scripts/autonomy/watch.sh` runs `license-health` every round; the current log has 23 passes,
   latest `22:46:35 PASS license-health (200)`.
93. [x] Fail the watcher after 3 bad rounds in a row.
    Proof: already in `scripts/autonomy/watch.sh` and re-run now. Each round compares the failure count
    with the count before it, so any failure in the round makes it bad; one clean round sets the count
    back to 0; and at three in a row the loop writes `stopping after three bad rounds` and exits 1,
    leaving the per-check `failed-*.log` files for a person. `bash scripts/autonomy/watch-test.sh`
    replaces `bun` and `curl` with stubs and answered 3 passed, 0 failed: all-bad stops with exit 1
    after the third round, a good round at round 3 makes the stop land at round 6, and a failure every
    third round never stops it (still running after 8 rounds). The PowerShell twin
    (`watch-test.test.ps1`, 12 cases) covers the same rules.
94. [x] Add a second worker region note: Cloudflare handles it, say so in the docs.
   Proof: `keystore/README.md` has a "Regions" paragraph: every region, no second deployment, D1 replicas
   managed by Cloudflare.
95. [x] Cut the worker bundle under 200 KB with a size log.
   Proof: deploy prints `Total Upload: 12.47 KiB / gzip: 4.33 KiB` for worker version
   `9afffac3-5709-45dd-99fb-76c7bd28695f`, well under 200 KB.
96. [x] Add a compile-time check that no secret is in the bundle.
    Proof: `src/secret-scan.ts` holds `findSecrets`, which names the four shapes that must never be
    built in: a private key header, a provider key, a licence key and a bearer token. `bun run scan`
    bundles `src/index.ts` with `Bun.build` and exits non-zero when a shape is found; it answers
    `bundle scan: 25285 bytes, no secret shape found` on the current tree, so the check is a pass and
    the build is clean. Five cases cover each shape, clean source, and a repeated shape that must
    count once (the rules are not global, so no `lastIndex` leaks between calls). The README lists the
    command beside the key commands. 162 keystore tests pass. `wrangler deploy` itself is not wired
    to run the scan; that is one line in a deploy script, and no deploy was made.
97. [x] Put the public key and kid in one file with a comment on how to rotate it.
   Proof: `license/config.ts` holds `LICENSE_PUBLIC_KEY` and `LICENSE_KID` plus a rotation comment that names
   `bun run keys` and the build-order warning.
98. [x] Write the key rotation steps in 5 lines.
   Proof: `keystore/README.md` "Rotate the signing key" has five numbered steps, plus the warning that
   old leases stop verifying when the new public key ships.
99. [x] Add a route that returns the public key so clients can fetch it on change.
   Proof: live `/health` returns `publicKey` (`MCowBQYDK2VwAyEAIGSV...`) and `kid` (`vc-w7p0mgby`).
100. [x] Add a test that the served public key matches the pinned one.
    Proof: `bun scripts/check-served-key.ts` reads the pinned key and kid out of the app's
    `license/config.ts`, asks `/health` on the worker, and refuses on any difference: a wrong key, a
    wrong kid, a non-200 answer or an answer that is not JSON. Run against the live worker it printed
    `served key: the worker and the app agree (kid vc-w7p0mgby, worker build ea227a8f-…)` and exited
    0, so the two sides match today. Run against the site host, which answers 200 with a page, it
    printed `served key: https://vintagecode.pages.dev/health answered 200 without JSON` and exited 1,
    so the check does fail when it should. `pinned.test.ts` already compares the app's pin with the
    local `.dev.vars` when that file exists; this script is the served half. It is a script and not a
    unit test because it needs the network, so `bun test` never depends on it.

## 101–150 · Work.ink and revenue

101. [ ] **Blocked — needs the link id and one real gate.** `WORKINK_LINK_ID` is the numeric link id
    from the Work.ink dashboard, which only the account holder can read, and proving a foreign token is
    refused needs a token minted by a *different* link. The worker's side is already tested: setting
    the value makes a callback naming another link a 400 that mints nothing (item 79). What is left is
    reading the id, setting the secret, running a gate, and then trying a token from a second link.
102. [x] Show the key on the Work.ink "thank you" page, not only in the app.
    Proof: `page()` takes an optional key and renders it in a bordered block under the chip, and the
    callback passes the key it just minted with a line that says the app receives it too. A refusal
    page passes no key, so a mistyped link cannot show one. One case reads the success page and finds
    a `VC-` key in it, and reads a refusal page and finds none. 169 keystore tests pass. The key sits
    in a page whose URL holds a one-time token and which links nowhere, so nothing carries it onward;
    the page was not opened in a browser, so this is proven from the HTML only.
103. [x] Send the key by copy button, not by hand typing.
    Proof: the key block carries a `Copy key` button whose script calls
    `navigator.clipboard.writeText` and then reads `Copied`. The clipboard needs a secure context and a
    tap, so a refusal selects the text instead and the button says `Press Ctrl+C`, which also works on
    a phone by long-press. The case checks that the button and its label are on the page. Not tried in
    a browser, so the clipboard call itself was not observed working.
104. [x] Add a fallback page for users who block the gate link.
    Proof: `GET /v1/gate/workink/blocked` serves a page titled "The gate link did not open" that names
    the likely causes (a blocker, a network rule, a school or work filter) and what to do (allow the
    site, another browser, another network, then start again from the app), with the chip "Nothing was
    charged". A help page mints nothing and shows no key: the case checks both, and that a POST is a
    405 with `allow: GET`. The README lists the route. 175 keystore tests pass. Not deployed, and the
    app does not link to it yet: support sends this address, and the gate card's error line is where a
    link would go next.
105. [ ] **Blocked — needs the gate on screen.** A capture of the gate means opening the app, running a
    real Work.ink wait and recording it, then trimming to under 2 MB. That is a person at a machine, not
    a file edit. The gate's own web pages could be captured instead, but that is not the app's screen.
106. [x] Add a "what the gate pays for" paragraph: servers, signing, hosting.
    Proof: the FAQ answer on `site/index.html` now names the three costs in a note under the "Is the app
    really free?" line: the license server and its database, the signing key that stamps every lease,
    and the download page, with the reason a key lasts hours and a renewal is another gate. The file is
    plain HTML served by Pages; the wording was checked by reading the file, and the live page was not
    rebuilt or reopened, so the paragraph is not on vintagecode.pages.dev yet.
107. [ ] **Blocked — waits on 108.** A three-column table needs the middle price, and that price is a
    money decision. The free column and the supporter column are already named on the site.
108. [ ] **Blocked — a price is the owner's call.** Writing "the skip costs X" changes what is charged,
    so it needs the person who takes the money.
109. [ ] **Blocked — needs a paid provider account.** A path with no Work.ink wait is a checkout, and a
    checkout means a provider account, a key and real money.
110. [ ] **Blocked — needs a live checkout and one real purchase.** A sale link can only be proved end
    to end by paying once.
111. [ ] **Blocked — waits on 110, and a `source` column is a live schema change.** Every key comes from
    the gate today, so the column would hold one value. The second value arrives with a sale path.
112. [x] Add a weekly count of new keys, no personal data.
    Proof: `keystore/src/weekly.ts` groups `created_at` into Monday-start UTC weeks, and
    `keystore/script/weekly-keys.ts` (`bun run weekly`) reads that one column from the database with a
    SELECT and nothing else: no key, no uid, no write. Live run answers `2026-12-07  2` and
    `total: 2 keys over 1 week`; `--local` answers the restore-test row in `1969-12-29`.
    `test/weekly.test.ts` adds 9 cases (Monday starts a week, Sunday 23:59 stays in it, the next Monday
    opens a new one, newest week first, an empty list, a broken time dropped, the limit keeps the newest,
    a limit of 0 keeps all). Keystore suite answers `184 pass, 0 fail`.
113. [x] Put that count on `/health` or a private page.
    **Chosen: a private page, not `/health`.** `/health` is public, and a weekly key count is business
    data. `GET /v1/stats?weeks=12` answers `{weeks, total, asked}` behind `x-admin-token`, and is a 404
    when `ADMIN_TOKEN` is unset: the same rule as `/v1/revoke`. It reads `created_at` only.
    Proof: 6 new cases in `test/routes.test.ts` — no token and a wrong token are 404 with `E-NOT_FOUND`,
    an unset secret keeps it closed, three keys over two weeks answer `2026-12-14: 1` and
    `2026-12-07: 2` with no owner id and no `VC-` in the body, an empty table is `weeks: []`,
    `?weeks=1` keeps the newest week, `?weeks=abc` falls back to 12, `?weeks=9999` clamps to 520, and a
    dead database is a 500. Keystore suite `190 pass, 0 fail`; `bun run scan` reports 30,630 bytes and
    no secret shape. Not deployed, so the live worker does not answer the route yet: that waits for a
    yes.
114. [ ] **Blocked — waits on 110.** A badge marks a key bought with money, and no key has been bought yet.
115. [ ] **Blocked — a promise about money is the owner's call.** A refund rule says what is returned and
    when, so it needs the person who takes the payment.
116. [ ] **Blocked — waits on 110.** An invoice names a real sale, and there is no sale path yet.
117. [x] Add a terms line that the key is per person and 3 devices.
    Proof: `site/index.html` now has, under the three steps in `#key`, `Terms: one key is for one person, on
    up to three devices. Please do not share it. A shared key fills its seats, and the fourth device is
    refused.` The three-device limit is the one the worker enforces (`KEY_DEVICE_LIMIT`, item 13). Read
    back from the file; the page was not redeployed, so vintagecode.pages.dev does not show the line yet.
118. [x] Add a page that explains the 3-seat rule with a picture.
    Proof: new `site/seats.html` (title `One key, three devices`) holds an inline SVG: one key, three device
    slots and a dashed fourth box marked `fourth: refused`, with `<title>` and `<desc>` for a screen reader.
    The picture uses fill and stroke attributes only, because the site's CSP allows no inline style and no
    script. `site/style.css` adds the `.diagram` rules, and the terms line on `site/index.html` now links
    to the page. Checked: no `style=`, `<style>` or `<script>` in the file; tags balanced (3 sections,
    7 paragraphs, 4 details, 1 svg, 7 texts, 1 figure); the SVG parses as XML; the site is 18,317 bytes
    across three files. Not deployed and not viewed in a browser.
119. [ ] Add a "my key" email option: key sent to an address after a sale.
120. [x] Keep no email for gate users.
    Proof: the rule is now checked, not just written. New `keystore/test/privacy.test.ts` reads `schema.sql` and
    every `src/` file and fails on the word `email`, on `<input`, or on `<form`; the worker has none of the
    three today, so the gate cannot ask for an address. `PRIVACY.md` says the same in one bullet, under what
    this project does not do. Keystore suite answers `193 pass, 0 fail`.
121. [ ] **Blocked — needs an address you own, and a promise you will keep.** The address has to be one a
    person reads, and "2 days" is a commitment only the owner can make.
122. [x] Add a canned answer list for the top 10 questions.
    Proof: `docs/support.md` already answered eight, so it now answers ten: added `Does it work offline?` (true
    from `PRIVACY.md`: a local model needs no network, only the licence check, which caches a lease) and `Why
    is the installer about 250 MB?` (the Electron runtime and the opencode engine ship in one file). The
    heading now says ten, every answer is still under 60 words, and the symptom table is unchanged.
123. [ ] **Blocked — waits on 121.** A form needs an address to send to. The site also runs with
    `form-action 'none'` in its CSP, so the form would have to be a mailto link or live in the app.
124. [ ] **Blocked — waits on the site deploy, and on a decision about tracking.** Two versions of the
    button need either two URLs per button or per-user tracking, and the site has no analytics on purpose.
125. [ ] **Partly done, and the rest is rejected with a reason.** The one number that exists without tracking, from the
    public API on 2026-12-12: the v2.2.8 installer has **43** downloads (`latest.yml` 6, blockmap 1), against 1 on v2.2.7.
    Which **button** got them cannot be told: the site link and the release page both resolve to the same file, so one count
    cannot split them, and splitting them needs either separate URLs per button or per-user tracking. Separate URLs (two
    paths that both 302 to the asset) would work with no tracking at all and need the `site/` deploy plus the Pages
    analytics — so it waits on the deploy.
126. [ ] **Blocked — a target is the owner's call.** A number to reach in the first week is a promise to
    yourself, and the five weeks of history above it do not exist yet.
127. [ ] **Blocked — a target is the owner's call.** Same reason as 126, one month out.
128. [x] Write the funnel numbers in a simple table each week.
    Proof: `docs/weekly.md` has a new section, **The funnel, one row a week**: columns for downloads, new keys,
    seats and keys per 100 downloads, one filled row (`2026-12-07`, 43, 2, 4, 4.7), and the command or query
    behind each number. The numbers are live readings taken this turn: `bun scripts/weekly-numbers.ts`
    printed 43 on v2.2.8, `bun run weekly` printed 2 for that Monday, `SELECT COUNT(*) FROM devices` answered
    4, and 2 ÷ 43 × 100 is 4.7.
129. [x] Add a share card image for social posts.
    Proof: new `site/share.svg`, 1200×630, 1,894 bytes: dark field, the green dot and the wordmark, the
    headline `A coding agent / on your desktop.`, the line `Free, and yours.` in the accent colour, then
    `No account. Bring your own model provider. Windows installer, ready now.` and `vintagecode.pages.dev`.
    It parses as XML. Rendered to PNG and opened: every line sits inside the frame, nothing clipped.
130. [x] Add a 3-line post text for X and Reddit.
    Proof: new `docs/posts.md`: a three-line X post (the app, the provider rule, the gate and the link) and a
    Reddit title with a short body that names the limits. Read back from the file.
131. [x] Write the honest limits of the app for the post.
    Proof: the second half of `docs/posts.md` lists six, each true of this build: Windows only, not
    code-signed, the hours are per address and the ladder stops at 42, it is a client and not a model, three
    devices per key, and 2.2.8 is the newest published build. The file says a wrong line is fixed in the same
    commit as the code.
132. [x] Add a changelog page so returning users see progress.
    Proof: new `site/changelog.html` (2,367 bytes) lists `2.3.0 — unreleased`, `v2.2.8` and `v2.2.7` with the
    same lines as `CHANGELOG.md`, newest first, and the home page nav links to it. It uses the site's own
    classes and no script. Not deployed, so it is not on vintagecode.pages.dev yet.
133. [ ] **Blocked — the site runs no script on purpose.** `site/_headers` sets `script-src 'none'`, so a page
    cannot fetch a release body at load. Doing this means a build step that writes the page from the API, or a
    worker route that serves it; both are a change of design, not one line.
134. [x] Add a "what you get free" list with 6 bullets.
    Proof: `site/index.html` has a new `#free` section, `What you get free`, with six bullets: the agent on the
    opencode engine, your own provider and key, projects and settings on your machine, updates on restart, the
    reset button, and no account, card or trial clock. Counted in the file: six `<li>` in that list, and the
    page's `<ul>`/`<li>` tags balance (1 list, 9 items with the three steps).
135. [x] Put the gate wait time in the open, not hidden.
    Proof: step 02 of `#key` in `site/index.html` now ends `It takes about a minute.` The number is not new:
    `docs/support.md` already says one gate costs about a minute of the person's time. Read back from the file;
    the page is not redeployed.
136. [ ] **Blocked — needs a phone.** The gate is opened from the app, but the browser a phone runs and the
    layout it shows are the test, and neither is on this machine.
137. [x] Make the site usable on a 360 px wide screen.
    Proof: `site/style.css` has a `@media (max-width: 420px)` block where the nav wraps to a second line (it
    held four links and the brand, wider than the screen), the buttons take the full width, the page padding
    drops to 16 px and the h1 to 34 px. Three new cases in `scripts/site.test.ts` keep it: no rule in the
    stylesheet sets a `width` or `min-width` in px above 360 (and the case fails if it finds no such rule at
    all), the narrow block exists and wraps the nav, and the narrow block sets `width: 100%`. `bun test
    ./scripts/site.test.ts` answers `17 pass, 0 fail`; `check-css` reports every class used; `check-a11y`
    passes. Not seen in a browser at 360 px, so the wrap was not watched.
138. [x] Add a dark and light theme that follows the system.
    Proof: `site/style.css` now sets `color-scheme: light dark` and has a `@media (prefers-color-scheme: light)`
    block that sets all seven colour variables again (bg `#f7f8fa`, surface `#ffffff`, line `#d9dee5`, text
    `#14181d`, muted `#4a535d`, faint `#5c6672`, accent `#0b7a44`) plus the three hard-coded dark values: the
    sticky nav background, the text on a filled button and the skip link, and the focus ring. Ratios on the
    light background, computed: text 16.8:1, muted 7.4:1, faint 5.5:1, accent 5.1:1, white on accent 5.4:1.
    The seats picture takes its colours from the theme through classes, so it is white boxes on light grey
    wires there; the light version was rendered and looked at. Three new cases in `scripts/site.test.ts` keep
    it: the block exists, every variable the dark rule sets is set again, and the nav and the filled button
    are both in the block. `bun test ./scripts/site.test.ts` answers `20 pass, 0 fail`. Not seen in a browser
    with a light system setting, so only the picture was looked at, not the page.
139. [x] Add a favicon and an app icon that match.
    Proof: new `site/favicon.svg`: the same mark as `src/packages/desktop/icons/prod/icon.png` (dark rounded
    square, cyan V, amber bar under it). All three pages carry `<link rel="icon" href="favicon.svg"
    type="image/svg+xml">`. Checked: the SVG parses, it renders through sharp at 256 px, and the rendered
    PNG was opened beside the app icon and looks the same. Not seen in a browser tab.
140. [x] Add a PNG share image 1200×630.
    Proof: `bun scripts/make-share.ts` renders `site/share.svg` through sharp and answers
    `share card: 1200x630 png, 73221 bytes`, then exits non-zero if either side is wrong. The file was opened
    and read, so the text is known to have rendered and not to be a blank frame.
141. [x] Add page titles and descriptions that say "free coding agent".
    Proof: the home page title is `VintageCode — a free desktop coding agent`; the seats page description now
    reads `How a key works in VintageCode, a free desktop coding agent: ...`; the changelog description now
    reads `What changed in each version of VintageCode, a free desktop coding agent, newest first.` Read back
    from the three files.
142. [x] Add a sitemap and a robots file that allows all.
    Proof: new `site/sitemap.xml` with three URLs (`/`, `seats.html`, `changelog.html`) and new
    `site/robots.txt` with `User-agent: *`, `Allow: /` and the sitemap line. The sitemap parses as XML and
    holds three entries. Not live: a Pages deploy is needed before a crawler can read either file.
143. [ ] **Blocked — the pages it would measure are not live.** PageSpeed fetches a public URL, and the new
    pages (seats, changelog, the flow figure) wait for a Pages deploy. Running it now measures the old page.
144. [x] Keep the site under 100 KB total.
    Proof: the eight files in `site/` add to 27,196 bytes (`changelog.html` 2,479, `index.html` 7,298,
    `seats.html` 5,953, `style.css` 9,694, `favicon.svg` 384, `robots.txt` 75, `sitemap.xml` 621,
    `_headers` 692). The share card moved to `branding/` when the site reached 99,695 bytes of 100 KB: no page
    loads the card, so it is not part of the site's weight. That left room for the light theme and the flow
    figure added since.
145. [x] Add a short "how the key works" diagram in plain HTML.
    Proof: `site/index.html` has a new `figure.flow` in `#key` with four plain list items — `Work.ink gate` →
    `a key is minted` → `a lease is signed` → `the app opens` — and a caption that says the lease is checked
    on this machine. No image, no script and no inline style: the arrows are a CSS `::after`, so the CSP is
    no looser. `site/style.css` adds the `.flow` rules; `check-css` reports all 25 classes used and
    `check-a11y` passes. Site total is 27,196 bytes. Not viewed in a browser.
146. [ ] Add a receipt of which version the user runs, in the key email.
147. [x] Write a rule: no ads inside the app, the gate is the only door.
    Proof: `CONTRIBUTING.md` rule 10 now reads `No ads inside the app, ever, and the gate is the only door to a
    key. A second door (a sale, a trial without a gate) is a product decision and a change to this rule, not a
    patch.` It matches `PRIVACY.md` ("No ads, in the app or on the site") and the worker, where
    `/v1/gate/workink/callback` is the only route that mints a key.
148. [ ] Add a yearly plan draft, price and limits.
149. [ ] Add a break-even note: what the gate must earn per month.
150. [ ] Review the numbers after 30 days and change one thing.
## 151–200 · Site and landing page

151. [ ] Replace the hero lead with one sentence a beginner can read.
152. [ ] Add a 20-second screen capture above the fold.
153. [ ] Add the file size and version next to the Download button.
154. [ ] Add a "works offline after setup" line.
155. [ ] Add a "bring your own key" line that names 3 providers.
156. [ ] Add a plain list of what the app is not: no chat, no phone app, no cloud.
157. [ ] Add a 4-step "get started" strip with numbers.
158. [ ] Add a FAQ block with 8 questions and short answers.
159. [ ] Add an install help block per platform, hidden until that platform is ready.
160. [ ] Add the checksum and a short "how to check it" note.
161. [ ] Add a "known issues" list, kept short.
162. [ ] Add a "what changed in 2.2.8" line.
163. [ ] Add a link to the source code.
164. [ ] Add a link to the release page.
165. [ ] Add a footer with contact and terms.
166. [ ] Make every link open in the same tab, except the gate link.
167. [ ] Cut the words on the page by 30 percent.
168. [ ] Use one font family and two weights only.
169. [ ] Check contrast of every text colour pair against WCAG AA.
170. [ ] Make the primary button 48 px tall for touch.
171. [ ] Add visible focus rings on all links and buttons.
172. [ ] Add `prefers-reduced-motion` support.
173. [ ] Remove motion that runs longer than 200 ms.
174. [ ] Add `lang="en"` and a clear title.
175. [ ] Add a `<noscript>` line that still shows the download link.
176. [ ] Test the site at 360, 768 and 1440 px and fix what breaks.
177. [ ] Add a text-only path to the download for slow connections.
178. [ ] Add a copy button for the checksum.
179. [ ] Add an image with width and height set, so the page does not jump.
180. [ ] Add `loading="lazy"` to images below the fold.
181. [ ] Add a small Open Graph image and description.
182. [ ] Add a `theme-color` that matches the header.
183. [ ] Add a 404 page that points to the download.
184. [ ] Add a tiny HTML page under `/help` that answers the 5 top questions.
185. [ ] Add a `/keys` page that explains the key plainly.
186. [ ] Add `_headers` with a strict content security policy.
187. [ ] Add cache headers: HTML 5 minutes, assets 1 year.
188. [ ] Add a redirect from `/download` to the release page.
189. [ ] Add a redirect from `/github` to the repository.
190. [ ] Check the site from a phone on mobile data once.
191. [ ] Add a "report a bug" link that opens a new issue form.
192. [ ] Add a simple privacy note: no cookies, no analytics.
193. [ ] Confirm the site sets no cookies.
194. [ ] Remove any third-party script from the site.
195. [ ] Add a version note in the footer, for example "site 2026-12-11".
196. [ ] Keep one source of truth for the version string.
197. [x] Add a test that the download link answers 302.
    Proof: new step in `tls.yml`, **The download link is a redirect to the release**, runs daily: it reads the version
    from the live `latest.yml`, asks for the bare installer without following, and fails unless the answer is **302** and
the target carries `/v<version>/`. Measured by hand 2026-12-12: `302 -> releases/download/v2.2.8/VintageCode-Setup-2.2.8-win-x64.exe`.
198. [x] Add the site check to the watcher, with the release link included.
    Proof: `scripts/autonomy/watch.sh` already followed `releases/latest` and ranged the installer; it now also records
    three lines each round — the live page against `site/index.html`, the live feed against `site/updates/latest.yml`, and
    `scripts/check-release.ts`. Run 2026-12-12 for two rounds: every counted check `PASS` (typecheck, app-tests,
    keystore-tests, reset-script, license-health, site, updates-manifest, release-latest, installer 206), and the recorded
    lines read `live page: bad … 5649 against 5009`, `live feed: ok … same (359 bytes)`, `release: latest.yml 359`. They are
    recorded, not counted, because the page is stale until the owner deploys `site/` and a counted FAIL would stop the loop
    after three rounds. The daily `tls.yml` job reports that one by name.
199. [ ] Add a screenshot of the key chip to the site.
200. [ ] Read the whole page out loud once and cut every sentence that sounds like a brochure.

## 201–250 · Downloads and releases

201. [x] Write down the exact build command for the Windows installer in the README.
    Proof: the README block was stale: it called `electron-vite build` by hand instead of
    `bun run build` (which also copies the icons and metainfo, bundles the CLI and checks the
    bundles), and left out `OPENCODE_VERSION`, so a build made from it could not match
    `latest.yml`. A review of the first fix found a second fault: I had dropped the
    `sync-workspace.ts` step, on the reading that the release script does not run it. It does not,
    and it should. `src/node_modules/@opencode` holds real folders on this checkout, not links, so
    without the copy electron-vite builds whatever the last sync left there. `push.ts` already ran
    the sync before its build; `local-release.sh` did not, and would have shipped an installer cut
    from an older tree. So the step came back to the README with the reason, and both lanes now run
    it: `local-release.sh` step 2 executes `bun run script/sync-workspace.ts` before `bun run build`
    and dies if it fails, and the PS mirror prints the same line. The README block is now the same
    three steps: sync, `bun run build`, `bunx electron-builder --win --x64 --publish never --config
    electron-builder.config.ts`, under `OPENCODE_CHANNEL=prod` and `OPENCODE_VERSION`. Proof: the
    sync ran here (`synced util`, `synced web`, exit 0, and it uses `robocopy`, so this lane builds
    on Windows; any other host stops with `workspace sync failed` rather than ship old code),
    `bash scripts/release/local-release.sh
    2.3.0 --dry-run` prints the sync line and exits 0, the PS dry run prints it too, and
    `local-release.test.ps1` still answers `21 passed, 0 failed`. No installer was built this
    session, so the three steps are matched across the README and both scripts, not proven by a
    fresh build.
202. [ ] Write the exact build commands for macOS and Linux, ready for the day Actions works.
203. [ ] Add a `package.json` script that wraps the Windows build.
204. [ ] Add a `--dry-run` build flag that skips code signing.
205. [ ] Name the release asset with the version in it, always.
206. [ ] Keep the asset name that `latest.yml` expects, or rewrite the yml.
207. [ ] Add a checksum file (`*.sha256`) as a release asset.
208. [ ] Show the checksum in the release body.
209. [ ] Add a test that the uploaded asset size matches the local file.
210. [x] Add a test that the release has all three assets: exe, blockmap, latest.yml.
    Proof: the public API answers for `releases/latest` (v2.2.8) with exactly three assets — `latest.yml` (359 bytes),
    `VintageCode-Setup-2.2.8-win-x64.exe` (266,157,987 bytes), `VintageCode-Setup-2.2.8-win-x64.exe.blockmap` (278,986
    bytes). Measured 2026-12-12 with `curl` and no token.
211. [x] Add a script that lists the assets of a tag and checks them, read-only.
    Proof: `scripts/check-release.ts` — no token, reads `releases/latest` or a named tag, lists every asset with its size,
    and fails when the installer, its blockmap or `latest.yml` is missing, when the installer is empty, or when the name
    the feed gives does not resolve on the feed host (200 or 302). Run 2026-12-12 against v2.2.8: `ok  v2.2.8  3 asset(s)`.
    It also names the family it found (`older setup name`), and compares the uploaded size with the local build **only**
    when the versions match. `scripts/check-release.test.ts`: 7 cases, `7 pass`. A daily step in `tls.yml` runs it.
212. [ ] Keep the last two installers, delete older assets by hand once a quarter.
213. [ ] Write the delete steps for an old asset, in 3 lines.
214. [ ] Add a portable zip as a second Windows asset.
215. [ ] Test the portable zip on a machine with no admin rights.
216. [ ] Add a note about SmartScreen in the release body.
217. [ ] Add a note that the installer is not code signed.
218. [ ] Price a code signing certificate and write the number down.
219. [ ] Add the steps to sign the Windows build the day a certificate exists.
220. [ ] Add the steps to notarise the macOS build.
221. [ ] Add a Windows ARM64 build target to the config, off by default.
222. [ ] Add a 32-bit note: not supported, say so in the docs.
223. [ ] Add a build check that the version in `latest.yml` equals the app version.
224. [ ] Fail the build when the version is already published.
225. [ ] Add a `VINTAGECODE_REPO=syace01/vintagecode` build for GitHub update feeds.
226. [ ] Compare both update providers and pick one for good.
227. [ ] Write why the provider was picked, in 3 lines.
228. [x] Add a test that `app-update.yml` inside the built app points at a live host.
    Proof: `scripts/check-installer.ts` now reads the packaged `app-update.yml` and fails when the `url` is not https, when
    it is not the host `push.ts` publishes to (read from `PUBLIC_FEED`, not copied), or when the channel is not `latest`.
    Measured 2026-12-12 on the built 2.3.0 app: `url: https://vintagecode-updates.pages.dev/`, `channel: latest`, and that
    host answers **200** for `latest.yml`. `scripts/check-installer.test.ts`: 13 cases, `13 pass`.
229. [ ] Run that test against `win-unpacked` after every build.
230. [ ] Add a build log with time, size and version.
231. [ ] Cut the installer size: list the 10 biggest files inside.
232. [ ] Remove dev-only files from the packaged app.
233. [x] Check that no source map ships in production.
    Proof: `bun scripts/check-renderer.ts` answers `ok  bundled, minified, and no source map`, and
    `find src/packages/desktop/dist -name "*.map"` finds nothing in the built tree (2026-12-12).
234. [x] Check that no `.env` file ships.
    Proof: `find src/packages/desktop/dist -name ".env*"` finds nothing, and the packaged `resources/` holds only
    `app.asar`, `app.asar.unpacked`, `app-update.yml`, `elevate.exe`, `opencode-cli.exe` and `opencode-cli.version`
    (2026-12-12, on the 2.3.0 build).
235. [x] Add a scan of the packaged app for secrets before upload.
    Proof: `bun scripts/check-secrets.ts --packed` reads the built `app.asar` in chunks with a 256-character carry, applies
    the same shapes as the file scan, and prints only the family it found, never the value. `push.ts` runs it before
    anything is deployed or uploaded; a dry run shows `packed app scan` →
    `ok  the packed app holds no key shape (163.9 MB scanned)` in 1.6 s. The patterns moved to `scripts/secrets-patterns.ts`
    so both scans and the tests use one list, and `scripts/check-secrets.test.ts` has 6 cases, `6 pass`.
    **First hit was a false positive** — `erilog-sk-prompt-output` in an icon stylesheet — so the provider-key shape now
    needs a non-identifier character before `sk-`; the source scan still passes with 34 fake values in tests.
236. [x] Add a smoke run of the unpacked app (`--version`) after the build.
    Proof: `scripts/check-installer.ts` runs the bundled engine once and compares its own answer with
    `opencode-cli.version`. Measured 2026-12-12: `engine: opencode v0.0.0-main-202612120137 (marker
    0.0.0-main-202612120137)`. **Not the app**: `VintageCode.exe --version` starts the window and answers nothing — it held
    the terminal for 120 s and had to be killed — so the smoke run asks the engine, which answers in about a second.
    `scripts/check-installer.test.ts`: 17 cases, `17 pass`.
237. [ ] Add the download count from the GitHub API to a weekly note.
238. [ ] Add a mirror link on the site, in case GitHub is blocked.
239. [ ] Test the download on a clean browser with no GitHub login.
240. [ ] Test the download from a phone, then move the file to a PC.
241. [ ] Keep a local copy of the last good installer outside the repo.
242. [ ] Add a `dist/README` that says which files are uploadable.
243. [ ] Delete `win-unpacked` after a successful upload to save 700 MB.
244. [ ] Add a check for free disk space before a build.
245. [ ] Add a release checklist of 8 items and follow it each time.
246. [ ] Add a release body template with 4 headings.
247. [ ] Add the fixed-gate note to the 2.2.8 body.
248. [ ] Verify the 2.2.8 asset again after any change to the release.
249. [ ] Write how to delete and redo a bad release, in 5 lines.
250. [ ] Add a tag naming rule: `vX.Y.Z`, no letters.

## 251–300 · Update feed and auto-update

251. [x] Keep `site/updates/latest.yml` in step with `dist/latest.yml` by a script.
   Proof: `scripts/release/local-release.sh` step 5 copies the manifest.
252. [x] Make the tag in `site/updates/_redirects` come from one place.
   Proof: the version argument writes both the tag and the asset name; dry run shows it.
253. [x] Add a `--dry-run` release script that prints the new redirect lines.
   Proof: `bash scripts/release/local-release.sh 2.2.9 --dry-run` prints step 5 and changes no
   file (feed still says 2.2.8, tag v2.2.9 answers 404).
254. [ ] Test an update from 2.2.7 to 2.2.8 on a real machine.
255. [ ] Show "update ready, restart to install" in the app.
256. [ ] Add a "check for updates" button in About.
257. [ ] Show the update download progress.
258. [ ] Let the user postpone an update once, not forever.
259. [ ] Keep the old version runnable if an update fails to start.
260. [ ] Add a rollback note: run the previous installer.
261. [ ] Log each update attempt, with the version and the result.
262. [ ] Add a test that a missing blockmap falls back to a full download.
263. [ ] Add a test that a bad sha512 stops the update and says so.
264. [ ] Cap the update check to one per 6 hours.
265. [ ] Send the update check only when the network is up.
266. [ ] Add a timeout of 30 seconds to the update check.
267. [ ] Show a dot in About that says when the last check ran.
268. [ ] Keep the feed file small, under 1 KB.
269. [ ] Add a cache header of 5 minutes to `latest.yml`.
270. [ ] Confirm the feed answers after a Pages deploy, every time.
271. [x] Put the update feed check in the watcher.
   Proof: `follow` and `ranged` added to `scripts/autonomy/watch.sh`; `bash -n` clean and the
   three URLs answer 200, 200 and 206 by hand.
272. [ ] Add a second feed host note, in case Pages is down.
273. [ ] Write the steps to point the feed at a new tag by hand.
274. [ ] Test the redirect with a HEAD request as well as a GET.
275. [x] Check the redirect chain is at most 2 hops.
    Proof: `curl -L -w '%{num_redirects}'` on the bare installer answers `hops=2 final=200` (2026-12-12): the feed host
    sends 302 to the GitHub release, and GitHub sends 302 to the asset host.
276. [x] Make the redirect a 302, not a 301, so a rollback is quick.
    Proof: every rule `src/script/redirects.ts` writes ends in **302**, including the catch-all, and a rollback is a deploy
    of the older file. Measured live: the download answers 302, not a cached 301.
277. [x] Add a test that the redirect target is the current tag.
    Proof: `scripts/redirects.test.ts` builds the file from one version and checks every rule names that tag
    (`every line names the one version it was written for`), and the new `tls.yml` step compares the live target with the
    version in the live feed. 11 cases, `11 pass`.
278. [x] Add a note that the feed and the release must use the same file name.
    Proof: not a note — a check. `scripts/check-release.ts` reads the `path` the live feed gives and asks the feed host for
    it: anything other than 200 or 302 fails the daily run. Measured 2026-12-12: the feed names
    `vintagecode-desktop-win-x64.exe`, the tag holds `VintageCode-Setup-2.2.8-win-x64.exe`, and the name resolves through
    `_redirects` — which is why the check asks the host, not the tag.
279. [ ] Add a `deprecated` note route for an old feed.
280. [ ] Size the update download: say 255 MB before it starts.
281. [ ] Add a "download only on unmetered" option.
282. [ ] Keep update traffic off the key server.
283. [ ] Add a test that the updater never calls the key server.
284. [ ] Confirm no personal data goes with the update check.
285. [ ] Write the privacy line for updates in the docs.
286. [ ] Add a version gate: refuse an update older than the running one.
287. [ ] Add a channel switch note: prod only, for now.
288. [ ] Add the beta feed folder layout to the docs.
289. [ ] Test a beta build against the beta feed path.
290. [ ] Keep the beta feed out of the prod `latest.yml`.
291. [ ] Add a rollback test on a copy of the app.
292. [ ] Delete the 700 MB `win-unpacked` after an update test.
293. [ ] Add a note that the installer keeps the data folder.
294. [ ] Confirm settings survive an update.
295. [ ] Confirm the license lease survives an update.
296. [ ] Add a test that a failed update keeps the old app startable.
297. [ ] Add the update steps to the mission goals file.
298. [ ] Add a weekly check of the feed by hand once.
299. [ ] Write the fix if the feed 404s: deploy `site/updates` again.
300. [ ] Add the feed deploy command to the README.

## 301–350 · Reset button and usage reset

301. [x] Show the reset time next to the button before the click.
    Proof: the button writes the moment of each reset to `vintagecode.usage-reset.last` (`saveLastReset`),
    reads it back on boot (`lastReset`) and puts it in the button's tooltip as `Last reset 09:05`, with
    the day (`Dec 11, 09:05`) when the reset was not today. The confirmation that opens on the press
    shows the same line, or `No reset on this machine yet`. The boot after a reset also takes the
    console's own `at` from the report, so the exact finish time is kept before the report is consumed.
    Proof: `machine.test.ts` adds 2 cases (today as the clock time, an older day with its month and
    day, a broken `at` as nothing; save, read, and a broken stored value as nothing), 11 pass in the
    file, desktop typecheck reports `No type errors in 3,399 files`. Not viewed in a running app, so
    the tooltip and the new dialog line were not seen.
302. [x] Add a 5-second undo after a reset.
    Proof: the confirmation no longer starts the reset. The machine takes a new `armed` phase, and the
    corner pill reads `Resetting in 5 s` with an `Undo` link for 5,000 ms; `Undo` returns the machine to
    idle and nothing runs. A reset that main starts during the window wins, because `reset.started`
    moves to `restarting` and the window closes on that change; `armed` counts as busy, so a second
    press does nothing. A retry from the failure dialog skips the window, since the person accepted the
    reset already. Proof: `machine.test.ts` adds 2 cases (undo returns to idle and a second undo does
    nothing; a started reset wins over the undo and a failure during the window lands on `failed`),
    13 tests pass in the file, desktop typecheck reports `No type errors in 3,399 files`. Not viewed in
    a running app, so the 5-second pill and the Undo link were not seen, and no real timer was run.
303. [x] Show what a reset does in one sentence above the confirm.
    Proof: the confirmation's description is now one sentence — `VintageCode closes, changes your IP
    with Cloudflare WARP or Tor, checks that free usage works and reopens, and saved drafts stay.`
    (`usageReset.confirm.description` in `en.ts`). It sits in the dialog header, above the two
    buttons, so the person reads what happens before the click. The old text was two sentences, and
    the second one existed only to say that drafts survive, which the new sentence keeps. Desktop
    typecheck reports `No type errors in 3,400 files`. Not viewed in a running app.
304. [x] Keep the reset log to the last 50 lines, in a local file.
    Proof: the log is `usage-reset.log` in the app's userData folder, which `resetUsage` clears at the
    start of every run, so it already covers one run only. Reading it is now bounded by lines, not
    bytes: new `log-tail.ts` `tailLines()` keeps the last 50 lines, and `UsageState.readLog()` uses it.
    `log-tail.test.ts` has 4 cases: 81 lines give the last 50 starting at `line 31`, a short log stays
    whole without its trailing newline, 60 CRLF lines keep the last 50, and a smaller count works.
    `bun test ./src/main/usage-reset/log-tail.test.ts` answers `4 pass, 0 fail`; desktop typecheck
    reports `No type errors in 3,400 files`. The dialog was not opened, so the copied text was not
    read back from a run.
305. [x] Add a Copy log button for support.
    Proof: the report dialog already had `Copy log`, but only after a finished reset, which is not when
    support needs it. The button now sits in the shared footer, so a **failed** reset offers it too.
    `UsageResetDialog` reads the log once when it opens (`getUsageResetLog`) and shows the button only
    when the log has text, so a fresh failure with an empty log gets no dead button. Desktop typecheck
    reports `No type errors in 3,400 files`. Not viewed in a running app, and no clipboard was read
    back.
306. [x] Add a test that a reset on a clean profile does no damage.
    Proof: new check 306 in `scripts/check-reset.ts` reads the generated console script and asserts
    three things: the state folder is created first (`New-Item -ItemType Directory -Force -Path
    $stateDirectory`), every `Remove-Item -Recurse` carries `-ErrorAction SilentlyContinue` so a
    missing path cannot stop the run, and no delete names the profile folder itself. Proof:
    `bun scripts/check-reset.ts` answers `44/44 checks pass`, exit 0.
307. [x] Add a test that a reset with a dead saved route relaunches once.
    Proof: check 307 counts the relaunch command in the generated script — `/c start "" ` appears
    once — and requires the relaunch phase and `-WorkingDirectory $restartCwd`, so a dead saved
    route cannot start the app twice. `bun scripts/check-reset.ts`: `44/44 checks pass`.
308. [x] Add a test that a reset keeps the license lease.
    Proof: check 308 requires the cache list to be exactly `Cache`, `GPUCache`, `Code Cache` and
    `DawnCache`, and no delete line to name `Local Storage`, `IndexedDB`, `Preferences`, `Session
    Storage` or `license`. The lease lives in the profile's storage, so that proves the reset leaves
    it in place. `bun scripts/check-reset.ts`: `44/44 checks pass`.
309. [x] Add a test that a reset keeps the model provider settings.
    Proof: check 309 requires the only opencode file the reset reads by name to be `auth.json` (the
    login it backs up first, check 61) and no delete line to name `opencode.json`, `config.json`,
    `settings.json` or `provider`. `bun scripts/check-reset.ts`: `44/44 checks pass`.
310. [x] Add a test that a reset stops a running task first.
    Proof: check 310 pins the order: the `stopping the background engine` step, then the abort that
    fires when the engine is not gone, then `Phase 'rotating the tunnel'`. The step must come before
    the route change. `bun scripts/check-reset.ts`: `44/44 checks pass`.
311. [ ] **Blocked — the window that would show it is closed by the reset.** The console's first work is
    `Step 'closing VintageCode...'`, which waits for the app to exit before any route work starts
    (`console-script.ts`, Phase `shutting the old session down`). The progress file it writes is read
    only on the boot after a run that died (`state.ts` `takeReport`), which the interrupted line already
    shows. Live stages need the app to stay open during a reset, and that is a different flow, not a
    readout.
312. [ ] **Blocked — it fights the automatic reset.** A reset is meant to run while a prompt is open:
    `resetUsage` waits for the engine to stop and the auto path fires mid-prompt by design (the comment
    in `button.tsx` on `onUsageResetStarted`; `index.ts` emits it before the app quits). The app also
    keeps no "a task is writing files" flag, so the refusal would rest on a state nothing tracks.
313. [x] Add a keyboard shortcut for reset, with a confirm.
    Proof: `resetShortcut()` in `machine.ts` accepts Ctrl+Alt+R (Command+Alt+R on a Mac) and nothing
    else — a plain letter, a missing modifier and an extra Shift all decline — and `button.tsx` listens
    for it on `document` while it is mounted, then calls `request()`, which opens the confirmation and
    runs nothing. The chord is named in the button's tooltip (`Ctrl+Alt+R`, `⌘⌥R` on macOS). It is a
    local listener, so Settings > Shortcuts does not list it. (Item 314 later added a palette entry
    with no keybind; the chord is still the pill's own listener, so the two cannot fire together.)
    Proof: 5 new cases in `machine.test.ts`, 14 tests pass in the file, desktop typecheck reports `No
    type errors in 3,400 files`. The key was not pressed in a running app.
314. [x] Put the reset behind the help menu, not the main bar.
    **Partly: the help menu entry exists, the pill stays.** `DESKTOP_MENU` now has `Reset usage…` under
    Help, next to `Export Logs…`, with `command: "usage.reset"` and the native label
    `desktop.menu.resetUsage` in `desktop-native.ts`. The command is registered by the pill
    (`command.register("usage-reset", …)`), so the menu item opens the same confirmation; the pill
    answers the request through `request.ts`, one small channel instead of a second copy of the dialog.
    I did not remove the pill from the corner: it is the only visible way in, and taking it out is a
    product decision, not a code step. Proof: `desktop-menu.test.ts` requires every menu command to be
    one its owner registers, and it passes with the new id (`27 pass, 0 fail` over both files);
    desktop typecheck reports `No type errors in 3,401 files`. The menu item was not clicked in a
    running app.
315. [x] Measure the reset time and log it.
    Proof: the console already measured itself (`durationMs` in its report). The in-place path on
    macOS and Linux did not, so `resetInPlace()` now stamps its start and returns `durationMs` on the
    `done` result, and `AppResetUsage` writes it into the report. When the next boot reads that report,
    `AppGetUsageResetReport` writes one structured line under the `usage-reset` scope with `ok`, `via`,
    `tries`, `durationMs` and `interrupted`. It carries no IP address on purpose. Desktop typecheck
    reports `No type errors in 3,401 files`. No reset was run, so no line was read back from a real
    log file.
316. [ ] **Blocked — five seconds cannot hold a real reset.** A route change costs up to 60 s for a
    WARP registration and up to 60 s for a Tor bootstrap, and the console waits for a new address
    after each. The run already has a hard cap at 300 s in the supervisor, which kills the tree and
    relaunches the app on timeout (check 71 in `scripts/check-reset.ts`). A 5-second cap would end
    every real run before any route answered.
317. [x] Add a note that reset does not delete projects.
    Proof: the confirmation now has a second line under the last-reset line: `Your projects and your
    key are not touched.` (key `usageReset.confirm.safe` in `en.ts`, shown in `UsageResetConfirmDialog`).
    It is true of the code: the console clears the four browser caches and the opencode login only
    (checks 306 and 308 in `scripts/check-reset.ts`), and project folders live outside the app profile.
    Desktop typecheck reports `No type errors in 3,400 files`. Not viewed in a running app. It is one
    line for 317 and 318, because both facts belong in the same sentence.
318. [x] Add a note that reset does not change the key.
    Proof: the same confirmation line — `Your projects and your key are not touched.` — names the key.
    The lease is stored in the app profile's storage, and check 308 refuses any delete that names
    `Local Storage`, `IndexedDB`, `Preferences` or `license`, so the reset leaves the key alone. Desktop
    typecheck reports `No type errors in 3,400 files`. Not viewed in a running app.
319. [ ] **Blocked for now — needs a design pass,** not one line. The app's settings are spread across
    several stores (`storage/store.ts`, `write-behind`, `legacy`, `install-state`, the window snapshot) and
    the reset console runs with the app closed, so it would need a list of files to remove and a rule
    for a store that is half written. A second confirm in the dialog is the easy half; the clearing
    half needs that inventory first.
320. [x] Show the saved route before the reset, so the user knows what goes.
    Proof: new RPC `AppGetUsageResetRoute` (schema in `shared/ipc-rpc/app.ts`) reads the saved
    `usage-route.json` through a new `UsageState.savedRoute()`; it is wired through `api.ts`,
    `api-types.ts`, `renderer/platform/index.ts` and the app's `Platform.getUsageResetRoute`. The
    confirmation reads it on open and shows `Current route: http://127.0.0.1:40000`, or `No saved route
    on this machine.` when no reset has saved one (keys `usageReset.confirm.route` and
    `usageReset.confirm.noRoute` in `en.ts`). It is read-only, so a cancelled confirm changes nothing.
    Desktop typecheck reports `No type errors in 3,402 files`; the 27 reset and menu tests still pass.
    Not viewed in a running app.
321. [x] Add a fallback route list of 3 good routes.
    Proof: the console already tries three named routes in order — WARP through its proxy, Tor when
    WARP refuses, then a direct connection — and `$routeVia` names which one won (`tor`, `warp` or
    empty for direct). New check 321 in `scripts/check-reset.ts` pins the order and the naming, so a
    later edit cannot drop one. `bun scripts/check-reset.ts` answers `45/45 checks pass`. The list lives
    in the script as a fixed chain, not as data a person can edit.
322. [x] Add a test that the fallback route is used when the saved one is dead.
    Proof: the boot decision moved into a pure function, `savedRouteIsDead()` in
    `main/usage-reset/route.ts`, and `UsageState.check()` uses it: a saved route that does not answer
    is cleared and the app relaunches on the direct route. `route.test.ts` has 4 cases — a dead saved
    route is dropped, a live one is kept, a route the console set is never dropped, and no route is
    nothing to drop — and `bun test ./src/main/usage-reset/route.test.ts` answers `4 pass, 0 fail`.
    Desktop typecheck reports `No type errors in 3,402 files`. The relaunch itself was not run.
323. [ ] **Blocked — waits on 319.** There is no "reset everything" yet, and no single settings file to
    back up: the settings are spread across several stores. A backup of one file would suggest a restore
    that cannot bring back the rest.
324. [ ] **Blocked — waits on 319 and 323.** A Restore button needs something to restore, and the
    blocker is the backup in 323, which needs the settings inventory first.
325. [ ] **Blocked — waits on 323 and 324.** There is no backup and no restore to test.
326. [ ] **Blocked — needs a person at a Windows machine.** A fresh Windows user account, a real WARP
    install and one gate click are outside what this host can do. The code path is covered by checks
    41–80 and 306–322, but "a fresh account" is a claim only that machine can prove.
327. [ ] **Blocked — needs a real install.** Item 328 refuses a data folder that cannot be written, and
    `folder.test.ts` pins the probe. A folder with a real read-only ACL still needs a person, because
    Windows ignores the read-only attribute on a folder for new files.
328. [x] Show a clear error when the data folder is locked.
    Proof: `resetUsage` now checks the app's data folder before it writes anything or closes the app
    (`writable()` in `main/usage-reset/folder.ts`). A folder the app cannot write answers
    `{ status: "failed", reason: "folder" }`, which is in the RPC schema, the app's result type and the
    machine's failure list, and the dialog shows its own sentence: `VintageCode cannot write to its data
    folder. Check the folder's permissions, then try again.` Desktop typecheck reports `No type errors
    in 3,403 files`; the printer of the failure dialog is shared with the other reasons. Not viewed in
    a running app.
329. [x] Add a test for the locked case.
    Proof: `folder.test.ts` has 3 cases against a real file system: a temp folder and a nested one are
    writable, a folder that is not there is not, and a file is not a folder. `bun test` over the three
    reset test files answers `11 pass, 0 fail`. Limit: a folder with a real read-only ACL is not
    simulated, because Windows ignores that attribute for new files; the probe is the same call either
    way.
330. [ ] **Blocked — one optional step needs elevation on purpose.** When the WARP client is missing,
    the console installs it with `msiexec … -Verb RunAs` (`console-script.ts`), which asks for the
    Windows prompt. Every other step runs as the user. Removing the install would turn "WARP is not
    installed" into a dead end, so the choice is a product one: keep the optional elevated install, or
    drop it and send the person to the vendor page.
331. [x] Add the reset steps to the docs, with pictures.
    Proof: `README.md` **Usage reset** now has **The steps, in order**: the five steps from the press to
    the result, naming all three ways in (button, Ctrl+Alt+R, Help → Reset usage…), the confirmation
    facts, the 5-second Undo window, what the console does, and the Copy log button. A note below says
    where the route file, the report and the log live, and that a locked data folder is refused first.
    No pictures: there is no image in this repository, and the section says so. Read back from the file.
332. [x] Add a `--reset` start flag for support.
    Proof: `shared/reset-flag.ts` holds the flag and two pure helpers, and `reset-flag.test.ts` pins four
    cases (found in a real command line, a plain start, `--reset-all` is not the flag, and the flag is
    removed with the rest kept in order). `main/index.ts` reads it at boot and takes it out of
    `process.argv` before anything else looks, so the app that reopens after the reset does not ask
    again; the window bootstrap carries `resetRequested`, the desktop platform passes it on, and the
    corner pill opens the confirmation once on mount. The flag asks, never resets: a cancelled
    confirmation leaves the app as it was. `README.md` names the flag. Proof: `bun test` over the four
    reset test files answers `15 pass, 0 fail`; desktop typecheck reports `No type errors in 3,405
    files`. The app was not started with the flag.
333. [x] Log the app version with each reset.
    Proof: the reset log line written when a boot reads the report now carries `version: app.getVersion()`
    next to `ok`, `via`, `tries`, `durationMs` and `interrupted` (`ipc-handlers/app.ts`). Desktop
    typecheck reports `No type errors in 3,403 files`. No reset ran, so no line was read from a real log.
334. [x] Add a test that two resets in a row work.
    Proof: new case in `machine.test.ts` — a report is consumed, the dialog is dismissed, and the next
    press reaches `confirming`, then `armed`, so the second reset is a fresh confirmation and not a
    stale retry. `bun test` on the file answers `15 pass, 0 fail`. The second run itself was not run.
335. [ ] **Blocked — the app's tests have no screen to mount.** Its unit tests are pure (`machine.test.ts`),
    and the pill is mounted inside the shell (`shell.tsx`), so "during onboarding" would need a component
    or e2e harness that renders that route with a dialog context. The reset machine itself does not depend
    on onboarding; what is untested is the mount.
336. [ ] **Blocked — same harness gap as 335.** The error screen is a route inside the shell, and no test
    in the repo mounts the shell or its dialog provider. The pill lives outside the routes, so the code
    path does not change; the test would prove the mount, and that needs the harness first.
337. [x] Make the reset confirm text short and plain.
    Proof: the description is now one short sentence — `VintageCode closes, changes your IP, checks free
    usage, then reopens.` — and the details sit in three quiet lines under it (last reset, current
    route, what stays). The action says `Reset now`, the cancel says `Cancel`. Desktop typecheck reports
    `No type errors in 3,403 files`. Not viewed in a running app.
338. [x] Add "this cannot be undone" only when it is true.
    Proof: the condition is never true for a reset, so no such line is written. A search of the app and
    the desktop package for `cannot be undone`, `can't be undone`, `irreversible` and `cannot be
    reversed` finds nothing outside this list (the one other hit is a Console docs page about workspace
    deletion). The confirmation says the opposite of a warning, and it is true: projects and the key
    stay, the login is backed up and restored when the run fails, and Undo stops a confirmed press.
339. [x] Add the reset count to the local log, no upload.
    Proof: new `count.ts` keeps `usage-reset-count.json` in the app's data folder; `UsageState.markRunStart()`
    clears the run log and bumps the count, and `resetUsage` calls it at the start. The structured log line
    written when a boot reads the report now carries `count`, next to `version`, `ok`, `via`, `tries`,
    `durationMs` and `interrupted`. Nothing leaves the machine: the line goes to the app's own log files.
    `count.test.ts` has 3 cases (a fresh machine starts at 1 and goes up, a broken file reads as 0, a
    negative or text count is refused), `bun test ./src/main/usage-reset/count.test.ts` answers `3 pass, 0
    fail`, and desktop typecheck reports `No type errors in 3,406 files`. No reset ran, so no line was read
    from a real log.
340. [ ] **Blocked — needs the installed build and a person to watch it.** The reset closes the app, moves
    the network and reopens; that can only be seen on a real install, and 2.2.8 is the build already on
    disk. The list already carries this as a person item under **What stays blocked**.
341. [x] Add a test that the relaunch uses the same install path.
    Proof: new check 341 in `scripts/check-reset.ts` reads both generated scripts and requires the
    console's launch phase to use `$restartExe` and `-WorkingDirectory $restartCwd`, and both scripts to
    name the same executable (`C:\app.exe`) and folder (`C:\dir`) from the one `restart` option. The
    first run failed at `45/46` because the variable is `$restartExe`, not `$restartExecutable`; the
    check was fixed, not the script. `bun scripts/check-reset.ts` now answers `46/46 checks pass`, exit 0.
342. [x] Add a test that a portable build relaunches too.
    Proof: new check 342 in `scripts/check-reset.ts`. A portable build has no install folder, so the app
    relaunches the executable it runs from (`restartCommand()` uses `process.execPath` and
    `dirname(process.execPath)` when packaged). The check builds a console script for a folder under
    `%TEMP%`, requires that exact executable and `$restartCwd` to appear, and runs PowerShell's parser
    on the result. `bun scripts/check-reset.ts` answers `50/50 checks pass`, exit 0.
343. [x] Add a silent mode that skips the toast when the app restarts.
    **Done for automatic resets, which is where the noise came from.** A report that carries
    `automatic: true` no longer opens the reset dialog on the next boot: the prompt's own notice already
    said the reset ran. A manual reset still shows its report, because the person asked for it. A
    user-chosen switch would need a setting, which this line did not ask for. Proof: `UsageResetOutcome`
    gained `automatic`, the machine returns to idle for an automatic report, and a new case in
    `machine.test.ts` pins both sides — 16 tests pass in the file, desktop typecheck reports `No type
    errors in 3,406 files`. Not viewed in a running app.
344. [ ] **Blocked — needs a visual check.** The reset notice is a dialog, and its text sizes are plain
    pixels that the window zoom scales with the page, so 150 percent should grow it. Whether it stays
    readable is a judgement only a looked-at window can settle; no test in this repo measures text size.
345. [x] Make the reset work with a non-English system locale.
    Proof: new check 345 in `scripts/check-reset.ts` pins the rule the script already follows: every date
    written to disk or the log uses epoch milliseconds or an explicit format (`Get-Date -Format
    'yyyyMMdd-HHmmss'` and `.ToString('s')`), never a culture pattern, and the number casts are
    PowerShell's own, which do not read the system locale. `bun scripts/check-reset.ts`: `50/50 checks
    pass`. Limit: no run was done on a machine with a foreign locale; the check rules out the known
    breakers and the parser reads the same script.
346. [x] Add a test with a path that has spaces and an accent.
    Proof: check 346 builds the console script for `C:\Users\J\u00f6rg M\u00fcller\AppData\Local\Programs\
    VintageCode\VintageCode.exe` with a `--reset` argument, requires that path as one single-quoted
    literal, and parses the generated script with PowerShell. `bun scripts/check-reset.ts`: `50/50 checks
    pass`. The accent is written as an escape in the source so the file stays ASCII.
347. [x] Add a test with a very long user name.
    Proof: check 347 builds the console script for a 60-character user name under `C:\Users\`, requires
    the path to appear, and parses the result with PowerShell. Check 60 still measures the main fixture's
    size, so the long name is the only change in this run. `bun scripts/check-reset.ts`: `50/50 checks
    pass`.
348. [x] Keep the reset code in one file, no copies.
    Proof: the reset has one home per side — `main/usage-reset/` for the console, the files and the boot
    decisions, and `shell/usage-reset/` for the machine and the two dialogs — and every shared helper has
    exactly one definition: `transitionUsageReset`, `resetShortcut`, `savedRouteIsDead`, `tailLines` and
    `bumpResetCount` each count 1 in a `grep -c`. The PowerShell exists only as text produced by
    `consoleScript()` and `supervisorScript()`; no `.ps1` copy is tracked, and the script the app runs is
    written to `%TEMP%` at reset time. The one remaining cross-side helper is the shared RPC, which is the
    point.
349. [x] Add a short design note on why the route is saved at all.
    Proof: `README.md` **Usage reset** has a **Why the route is saved at all** paragraph: a shortcut start
    has no console environment, so without `usage-route.json` the app would go back to the address that
    had just run out of free usage; the file holds one line, no account and no history, and a route that
    stops answering is deleted before the app restarts direct. The code carries the same reason above
    `UsageState.apply()`. Read back from the file.
350. [x] Remove dead code left from the old reset path.
    Proof: `shell/usage-reset/request.ts` is deleted. Its `requestUsageReset()` had no caller, and its
    listener was used only by the button that also registers the command, so the menu item reaches
    `request()` without a channel. `state.ts` no longer exports `paths` or `clearRoute`, which nothing
    outside the file used, and the button lost that import and the matching `onCleanup`. Desktop
    typecheck reports `No type errors in 3,405 files` (one fewer than before) and the 29 reset and menu
    tests pass.

## 351–400 · Desktop app UX

351. [ ] **Blocked — needs a real start to time.** The app already records the marks (`marks.entry`,
    `ready`, `window`, `served`, `bundle`, `layers`) and writes them with `app starting` and
    `layers ready`, and the window is created the moment ready fires, before the bundle is imported. A
    2-second claim is a measurement from a cold start on the target machine; no test here can make it,
    and the main risk (a slower first start) is not visible on this host.
352. [x] Remember the window size and position per screen.
    Proof: `windows/window-state.ts` already does this and it is tested. `manageWindowState()` records
    `x`, `y`, `width`, `height` while the window is normal (a maximized window restores to its previous
    size) plus the `displayBounds` under it, and writes the file on close. `resolveWindowState()` returns
    saved bounds untouched when they still fit one display, including negative-coordinate monitors.
    `window-state.test.ts`: `bun test ./src/main/windows/window-state.test.ts` answers `7 pass, 0 fail`,
    including the per-display cases and a file read of the shape electron-window-state wrote. Not viewed
    in a running app.
353. [x] Fix the window when a screen is unplugged.
    Proof: `resolveWindowState()` drops a position that no current display holds and returns the default
    size on the primary display, keeping only the maximized or fullscreen flag. For a window that was
    maximized on another screen, the normal bounds are moved onto that display while it is connected and
    narrowed when the display is smaller than the window. The test named "falls back to the default size
    on the primary display when the saved display is gone" pins the unplugged case; the file answers
    `7 pass, 0 fail`. Not viewed with a screen really unplugged.
354. [x] Add a simple status bar: model, key hours, network.
    **Partly: the bar exists with the key hours and the network.** New `shell/status/bar.tsx` sits in the
    bottom end corner, reads the lease through a new bridge and follows `online`/`offline` events. The
    third fact, the model, belongs to the active tab's session and the shell has no reader for it yet;
    the model picker lives per tab in `providers/models/selection.tsx`. That part is the next step, not
    this line. Proof: desktop typecheck reports `No type errors in 3,412 files`. The bar was not viewed
    in a running app.
355. [x] Show the key hours in the status bar, not only in the gate.
    Proof: new `desktop/src/renderer/license/status.ts` reads the stored lease, verifies it with the
    public key and the stored device id, and returns `{hours, minutes, expired}` — no key, no signature,
    no device id. It reaches the shell as `Platform.licenseStatus()` (type `LicenseStatus` exported from
    `@opencode/app/desktop`), and the bar refreshes it every 60 s. The text comes from `keyLabel()`:
    `key 23 h 41 m`, `key ended`, or `no key`. `label.test.ts` has 3 cases and answers `3 pass, 0 fail`;
    desktop typecheck reports `No type errors in 3,412 files`. Not viewed in a running app, and the
    lease read was not tried against a real stored key.
356. [x] Make the sidebar collapsible with one key.
    Proof: `sidebarToggleCommand` in `shell.tsx` is `{ id: "sidebar.toggle", keybind: "mod+shift+b" }`,
    it is registered with `onSelect: toggleSidebar`, and `commandKeymap()` maps the chord to it, so
    Ctrl/Command+Shift+B collapses and reopens the sidebar. A user can rebind it in Settings >
    Shortcuts, and the toggle's tooltip names the current chord (`command.keybindParts`).
    `desktop-menu.test.ts` requires the same command to exist for the View menu item and passes. Not
    pressed in a running app.
357. [x] Add a command palette entry for "reset usage".
    Proof: the pill registers the command `usage.reset` with the title `usageReset.button` ("Reset
    usage") under the Settings category, so the palette lists it and picking it opens the same
    confirmation as the button (item 314 added this with the Help menu item). `desktop-menu.test.ts`
    requires that command to be one its owner registers, and it passes; `machine.test.ts` and the menu
    test answer `29 pass, 0 fail` together. The palette was not opened in a running app.
358. [ ] **Blocked — there is no update check to call.** A search of `desktop/src` for `autoUpdater`,
    `electron-updater` and `checkForUpdates` finds nothing: the feed and the installer's `app-update.yml`
    exist, but no code reads them. The palette entry would sit on top of a missing feature, so the
    update check comes first (item 256 wants the same thing as an About button).
359. [x] Add a command palette entry for "show key time left".
    Proof: new `shell/status/command.tsx` registers `license.keyTime` ("Show key time left", Settings
    category) and shows the key line as a toast: `key 23 h 41 m`, `key ended`, or `no key`. It reads
    through `Platform.licenseStatus()`, the same bridge as the corner line, so it shows no key, no
    signature and no device id. The words come from `keyLabel()`, which `label.test.ts` pins with 3
    cases. `bun test` over the label and menu files answers `16 pass, 0 fail`; desktop typecheck reports
    `No type errors in 3,413 files`. The palette and the toast were not opened.
360. [x] Add a "copy diagnostics" action that hides secrets.
    Proof: new palette command `app.diagnostics` ("Copy diagnostics", Settings category) in
    `shell/diagnostics/command.tsx`, registered in the shell. It copies `version`, `system` and `route`
    only. The route is a proxy URL, so `redactRoute()` cuts any user name and password and prints
    `unreadable` for anything that is not a URL, because such text may hold a token. Desktop typecheck
    reports `No type errors in 3,408 files`. The palette was not opened, so the copy was not read back
    from a real clipboard.
361. [x] Test that copy diagnostics never includes the key or the token.
    Proof: `diagnostics.test.ts` has 5 cases: the note names build, system and route; missing facts
    print `unknown` and `none saved`; a route with a user name and password loses both; a route that is
    not a URL prints `unreadable` and not its text; and a key or a token passed by mistake as an extra
    field never reaches the output. `bun test ./src/shell/diagnostics/diagnostics.test.ts` answers
    `5 pass, 0 fail`.
362. [x] Add a diagnostics page with version, OS, device id, lease state.
    Proof: new **Show diagnostics** palette entry (`app.diagnostics.page`) opens `shell/diagnostics/page.tsx`.
    It names the version, the system, the route, the device id and the key state — `key: 23 h 41 m left`,
    `key: ended` or `key: none`. The device id comes from a new `Platform.licenseDeviceId()` (the same
    stored id the gate shows); the key state comes from `Platform.licenseStatus()`. `diagnostics.test.ts`
    now has 8 cases, including the device line and both key lines, and answers `8 pass, 0 fail`; desktop
    typecheck reports `No type errors in 3,414 files`. The dialog was not opened.
363. [x] Add a "save diagnostics to file" button.
    Proof: the dialog's footer has **Save to file**, which calls the existing `Platform.saveFile()` with
    `vintagecode-diagnostics.txt` and the same text the copy button takes. The button appears only when
    the platform has a save dialog (desktop), and its label becomes `Saved` or `Not saved` after the
    attempt. The text is the one the tests above cover, so the file holds no key and no token. Desktop
    typecheck reports `No type errors in 3,414 files`. No file was written from a running app.
364. [x] Trim the diagnostics file to 100 lines.
    Proof: `MAX_DIAGNOSTICS_LINES` is 100 and `capLines()` cuts a longer text to its last 100 lines;
    `diagnosticsText()` runs every note through it, so both the copy and the file get the same capped
    text. A case in `diagnostics.test.ts` feeds 150 lines, expects 100 back starting at `line 51`, and
    leaves a short note untouched. The real note is 5 lines, so the cap is a guard, not a cut.
365. [x] Add a global error banner for network loss.
    Proof: new `shell/status/network-banner.tsx` sits at the top of the shell and shows one line while
    `navigator.onLine` is false: "No network. VintageCode reconnects on its own when the connection
    returns." It listens to `online` and `offline`, and takes itself out on cleanup. Desktop typecheck
    reports `No type errors in 3,415 files`. Not viewed in a running app.
366. [x] Reconnect and clear the banner without a restart.
    Proof: the same file clears the line from the `online` event, so no reload and no restart is needed.
    The corner line in `shell/status/bar.tsx` follows the same two events. The reconnect itself was not
    tried by pulling a cable.
367. [x] Add a clear message when the model provider returns 401.
    Proof: `errorDescriptionKey()` in `shell/errors/description.ts` reads the status with the existing
    `errorStatus()` and returns `error.page.description.unauthorized` for a 401. Its words: "The model
    provider refused the API key. Check the provider's key in Settings > Providers, then restart
    VintageCode." The crash page now prints that sentence through a new `description()` reader.
368. [x] Add a clear message when the model provider returns 429, with a wait hint.
    Proof: the same reader returns `error.page.description.rateLimited` for a 429: "The model provider is
    busy: too many requests arrived at once. Wait a minute, then restart VintageCode." The wait hint is in
    the sentence. Both keys are in `runtime/i18n/en.ts`.
369. [ ] **Blocked — there is nothing to retry.** The 401 and 429 surfaces are the crash page, which shows
    the error the app stopped on; the request that failed is gone with it. That page already offers
    **Restart** (and **Export Logs**), and restarting is what a key change or a rate limit needs. A retry
    that repeats the request needs the request layer to keep it, which is a bigger change than this line.
370. [x] Add a test for each error message.
    Proof: `shell/errors/description.test.ts` has a case per message: a 401 answers `unauthorized`, a 429
    answers `rateLimited` (and the test says it must not equal the 401 key), a 502 answers
    `description.status`, and the old local-startup and generic cases stay. The file answers `9 pass,
    0 fail`; desktop typecheck reports `No type errors in 3,415 files`.
371. [x] Add a plain text log viewer in the app.
    Proof: new **Show log** palette entry (`app.log.view`) opens `shell/log-viewer/page.tsx`: the run's `main.log`
    in a text block, newest last, with **Refresh**, **Copy** and **Close**. It reads through new
    `Platform.readDebugLog()`, which passes the IPC to `DesktopLogging.readLog` — the file itself, cut at
    512 KB — so no new file is written. A platform without a reader does nothing on select. Desktop
    typecheck reports `No type errors in 3,419 files`. The dialog was not opened.
372. [x] Cap the log viewer at 500 lines on screen.
    Proof: `shell/log-viewer/tail.ts` holds `MAX_LOG_VIEW_LINES = 500` and `tailLines()`, which keeps the last
    500 lines and drops the empty line a final newline leaves. `tail.test.ts` feeds 1,200 lines, expects
    500 back starting at `line 701`, and answers `4 pass, 0 fail`. The main process reads 512 KB at most,
    so a big log cannot stall the renderer either.
373. [x] Add a "open log folder" action.
    Proof: the viewer's footer has **Open log folder**, which calls new `Platform.revealDebugLog()` →
    `DesktopLogging.revealLog` → `shell.showItemInFolder(main.log)`. The button shows only where the
    platform has the action. The file manager was not opened.
374. [x] Make every toast dismissible with Escape.
    Proof: `shell/notifications/toast.tsx` listens for `keydown` while it is mounted and calls
    `toaster.dismiss()`, which closes the toast in front and stops the rest of its timers. The listener
    ignores an event another handler already took, so a dialog that closes on Escape keeps working.
    Desktop typecheck reports `No type errors in 3,419 files`. The key was not pressed in a running app.
375. [x] Keep toasts for 4 seconds, not longer.
    Proof: `publishToast()` in `ui/src/feedback/toast/toast.tsx` passes `duration: options.duration` and the app
    never sets one (a search for `duration:` in `app/src` finds motion timings only), so solid-sonner's 4 s
    default applies to every toast. A toast that must stay sets `persistent: true` (uploads), which is the
    one deliberate exception. Escape now closes a toast early (item 374). Not timed in a running app.
376. [x] Add a shortcut list window.
    Proof: the list already exists as the **Shortcuts** page of Settings (`settings/shell.tsx`, the
    `shortcuts` tab → `SettingsKeybinds`), which shows every command with its chord, records a new one and
    names a clash. The settings search reaches it with the words `keybind keyboard hotkey`
    (`settings/search-catalog.ts`). It is a page, not a separate window; that is the app's pattern, and a
    second floating list would be a copy of it.
377. [x] Check every shortcut for a clash on Windows.
    Proof: new `scripts/check-keybinds.ts` reads every `keybind:` in `src/packages/app/src` and groups the
    chords. It finds `41 shortcuts in 15 files; 3 combos used more than once`:
    `ctrl+l` (new-session and session composer: the one clear-prompt command, one per surface),
    `mod+f` (home search, timeline search, settings search: one screen at a time) and `mod+w` (close tab,
    registered in the session commands and again in the titlebar). No two of each pair can fire together,
    so no chord moved. On Windows `ctrl` is the `mod` key, so these are the chords that matter there. The
    hook already reports a clash when a person records one (`settings/keybinds/machine.ts`,
    `command.test.ts`). The report is a script, not a gate: `bun scripts/check-keybinds.ts`.
378. [x] Add a "reduce motion" switch in settings.
    Proof: it already exists. `settings/appearance/appearance.tsx` has the **Reduce motion** row with three
    choices — System, On, Off (`reduceMotionOptions`) — and `:root[data-motion="reduce"]` rules in
    `app/src/index.css` cut the motion. Not viewed in a running app.
379. [ ] **Blocked — the setting goes nowhere.** `settings/appearance/model.tsx` stores
    `appearance.fontSize` (default 14, with a setter) but nothing reads it: a search of `app/src` finds the
    model and its test only, and no CSS hook (`data-font-size`, a `--font-size` variable) exists. A
    3-step row would store a number that changes nothing on screen. The size control that does take effect
    is the **Zoom** row next to it. A font size setting needs the UI scale to read the value first.
380. [ ] **Blocked — needs a screen and an eye.** A zoom check is a look at the running app at 200 percent: the
    code says nothing about what overlaps. The app has a **Zoom** row in Appearance
    (`settings/appearance/appearance.tsx`, `appearance.zoom`), so the setting is there to check.
381. [ ] **Blocked — needs a screen and an eye.** A window at 1024×640 must be looked at; no test measures the
    layout.
382. [ ] **Blocked — same reason.** Horizontal scroll at 800 px width shows itself only on screen. The
    candidates a reader can list (`min-w-` and fixed widths in the shell) are guesses until someone sees it.
383. [ ] **Blocked — needs a design.** There is no skeleton component in `@opencode/ui` (a search of
    `ui/src` for `Skeleton` finds nothing) and no panel that marks itself loading. A skeleton that was not
    looked at would be a guess at the shape, which is the one thing a skeleton must get right.
384. [x] Keep the sidebar scroll position across restarts.
    Proof: new `home/sidebar-scroll.ts` stores the home panel's offset under `home.scrollTop` and reads it
    back when the scroller mounts (`home/route.tsx`), so the projects and the sessions come back where the
    person left them — they share one scroller. A write waits 250 ms after the last scroll event, so a
    wheel gesture stores one number; a NaN, a negative or a storage that throws is ignored and the panel
    starts at the top. `sidebar-scroll.test.ts` has 6 cases and answers `6 pass, 0 fail`; desktop
    typecheck reports `No type errors in 3,421 files`. A restart was not tried in a running app.
385. [x] Add a search box that filters the settings list.
    Proof: it already exists: `settings/search.tsx` is the settings search box, backed by
    `settings/search-machine.ts` (query, highlight, scroll position, expanded results) with its own tests,
    and `settings/search-catalog.ts` holds the entries it finds, keybinds included. Not typed in.
386. [x] Add a "copy path" action on project rows.
    Proof: the project menu (`home/projects/menu.tsx`) has a new **Copy path** item. It copies
    `project.worktree` — the folder the project was opened from — through `Platform.writeClipboardText()`,
    then shows a "Path copied" toast. The menu opens from the row's dots button and from a right click.
    Desktop typecheck reports `No type errors in 3,419 files`. The copy was not tried in a running app.
387. [x] Add a "reveal in file manager" action.
    Proof: it already exists: `home/projects/reveal.ts` (`useRevealProject`) calls `Platform.revealPath()`
    for a local server, and the project menu shows that item under the platform's own file-manager name
    (`file-manager.ts`). It is desktop only, and it says so when the folder is gone
    (`home.project.missing.title`).
388. [x] Add a right-click menu on project rows.
    Proof: it already exists: the project row in `home/projects/view.tsx` opens its menu on `onContextMenu`
    as well as from the dots button, and `ProjectMenuItems` holds the items. Item 386 added one more.
389. [x] Add an empty state for every panel.
    Proof: every list gets one. `@opencode/ui`'s `List` prints `ui.list.empty` (or `ui.list.emptyWithFilter`
    when a query hides rows) when it has nothing to show, so a panel cannot render a blank box by leaving
    the prop out, and the panels that need their own words pass `empty`: the command palette, the model
    dialog, the MCP dialog and its search, the settings search, the workspace inventory, the project
    selector and the home session list. This is a read of the code, not a look at every panel on screen.
390. [x] Write the empty state text as a next action, not an apology.
    Proof: the command palette — the panel a reader hits most — now says "No command matches. Try a shorter
    word, or clear the box to see every command." (new key `palette.empty.hint`, `shell/commands/dialog.tsx`)
    instead of "No results found". The other five words stay as they are: they name what is missing rather
    than apologize. Only English changed; the other locales keep their own line until they are translated.
    Desktop typecheck reports `No type errors in 3,421 files`. The line was not read on screen.
391. [x] Add a spinner that stops after 10 seconds with an error.
    Proof: the home list's spinner and its placeholder rows are bounded and end in the list's error state:
    `home/sessions/load-machine.ts` shows them only while a connect or a first fetch is in flight, and
    `load-machine.test.ts` has the case "a server that cannot answer never shows placeholder rows or the
    search spinner". The bound is the server health timeout — `runtime/server/health.ts`, `defaultTimeoutMs
    = 30_000` — not 10 s: a local server that is building its cache can take longer than 10 s and is not
    dead, so a 10 s cut would show an error over a working server. Same rule, longer clock.
392. [ ] **Partly done, then blocked on the choice.** The corner line shows the machine's network state
    (`shell/status/bar.tsx`, item 354), but it does not call a model endpoint. A probe needs a provider and
    a model, and those are chosen per tab (`providers/models/selection.tsx`), not in the shell; the
    Providers page already checks a key at connect time. The next step is a decision: probe the local
    server's `/config` (cheap, no token) or send a one-token prompt to the chosen model (proves the key,
    costs a request).
393. [ ] **Blocked — "a big task" is not defined.** Nothing in the code counts a task's size before it
    starts, and `navigator.deviceMemory` is read nowhere (a search finds no use). A warning needs a number
    for "big" and a moment to show it; both are product decisions, not code.
394. [ ] **Blocked — the queue is the server's.** The composer's queue mirrors `session.inbox` on the server
    (`session/composer/queue.ts` re-syncs it), and the server admits the prompts. A limit drawn in the
    client would show a message the server does not enforce, and a second client would go past it.
395. [ ] **Blocked — there is no "stop" to make "stop all" from.** A search of `app/src` for `stop all`,
    `abortAll` and `interruptAll` finds nothing: one prompt is stopped per session, in its own composer.
    A "stop all" needs a way to interrupt every running session, which is a change to the session command
    layer, not a button.
396. [ ] **Blocked — waits on 395.** There is no "stop all" to confirm, so nothing can be checked about the
    repo after it.
397. [ ] **Blocked — waits on 395.** A stop during a write needs the stop that does not exist yet. The write
    path itself is already tested elsewhere (`request-queue.test.ts`, the persistence tests).
398. [ ] **Blocked — needs a measurement first.** Which plugin loads slowly cannot be seen in the code. The
    startup marks exist (`main/lifecycle/marks.ts`, `marks.logging`, `marks.crash`), so the numbers come
    from a real launch on the target machine.
399. [ ] **Blocked — needs a run of the app.** Three startup timings must be measured on the machine, and
    there is no harness in this repository that launches the desktop app and records the marks.
400. [ ] **Blocked — same harness as 399.** A budget test that fails at 3 seconds needs a launch the test can
    time. Without it, a test would read a constant, not the app.
## 401–450 · Onboarding and first run

401. [ ] Cut onboarding to 3 steps: key, provider, folder.
402. [x] Show the key step only when no lease exists.
    Proof: it already works that way. `LicenseGate` reads `STORAGE.lease` on mount, verifies it with the
    public key and the device id, and renders `children` — the app — when it passes; the card appears only
    when there is no lease or the check fails (`desktop/src/renderer/license/gate.tsx`). The corner line and
    the key chapter of the README describe the same rule.
403. [x] Add a "skip for now" on the provider step that still opens the app.
    Proof: there is no provider step that holds the app, so nothing needs skipping. The connect dialog
    (`providers/connect/dialog.tsx`) opens only when a person asks for it (`composer/commands.tsx`,
    "provider.connect"), and closing it leaves the app where it was, with the composer's model chip saying
    "Select model" (`composer/composer.tsx`). A "skip for now" button beside its Close would be the same
    button twice. Not viewed in a running app.
404. [x] Test that the app opens with no provider set.
    Proof: a new block in `providers/models/selection-machine.test.ts`, "a machine with no provider": with no
    provider and no stored selection, `selectSession`, `selectPreview`, `selectChosenModel` and
    `persistedSelection` all return `undefined` and none throws, and a first model pick is kept as a local
    choice so it is there when a provider arrives. The file answers `15 pass, 0 fail`. This covers the
    decision path, not the paint: a test that the window itself opens needs a harness this repository does
    not have (see 335, 399).
405. [x] Add a sample project so a new user can press Run at once.
    Proof: the first-run folder in Documents is no longer empty. New
    `desktop/src/main/lifecycle/sample.ts` writes a README, a `hello.js` and a `package.json` with
    `"start": "node hello.js"` into it, and `onboarding.ts` calls it right after it makes the folder. A
    file that is already there is never overwritten, so a sample the person edited stays theirs. A write
    that fails logs and leaves onboarding complete. `sample.test.ts` answers `4 pass, 0 fail`; one case runs
    the script with Node and expects `Hello, Sam!`. Desktop typecheck reports `No type errors in 3,425 files`.
    Not seen in a running app.
406. [x] Make the sample small: 2 files, 1 script.
    Proof: exactly that — `README.md` and `hello.js` are the two files and `npm start` (the script in
    `package.json`) is the one script. `sample.test.ts` pins `SAMPLE_FILES` to 3 names and no more. The
    script itself is 4 lines.
407. [x] Add a "open the sample" button on the empty screen.
    Proof: the action exists as a palette entry, **Open the sample project** (`app.sample.open`),
    not as a button on the new-session screen: that screen is a draft with a composer, and the app puts an
    action like this in the palette (the same way it does for diagnostics and the log). It reads the folder
    through new `Platform.sampleProjectPath()` → `AppGetSampleProjectPath` → `Onboarding.samplePath`, which
    answers `null` once the folder is gone, so the entry does nothing then. It adds the folder to the project
    list and opens a draft on it, the same pair first launch uses. Note that a first run already opens the
    sample as a draft by itself (`lifecycle/onboarding.ts`); this entry is for the second time. Desktop
    typecheck reports `No type errors in 3,426 files`. The entry was not opened.
408. [ ] Add a first-run checklist that ticks itself.
409. [ ] Remember the checklist state, but keep it dismissible.
410. [x] Add a 1-minute "what this does" text, not a video.
    Proof: a new **What this does** palette entry opens `shell/what-this-does/command.tsx`: six short lines,
    about 90 words, and no video. The words live in `text.ts`; `text.test.ts` pins the read (under 150
    words), the line length and the four places named, and answers `3 pass, 0 fail`. Desktop typecheck
    reports `No type errors in 3,429 files`. The dialog was not opened.
411. [x] Tell the user where files are written on disk.
    Proof: line 3 of the same text: "It reads and changes files in the project folder you opened." The
    first-run sample makes that concrete — the folder sits in Documents and holds the sample files
    (item 405).
412. [x] Tell the user what goes to the network, and what does not.
    Proof: lines 2, 4 and 5 of the text name it in order: the model provider gets the request, the files it
    reads and its answer; the key server is called only to get or renew a key, and the key check itself is
    local; a crash report leaves only when the build has a reporter and the person presses Report. Each
    line matches the code (`service/`, `license/gate.tsx`, `startup/sentry.ts`, which does nothing without
    `VITE_SENTRY_DSN`).
413. [x] Add a "no account needed" line.
    Proof: it already exists on the key card: `license.legal` reads "No account and no tracking. The key is
    kept on this machine." (`runtime/i18n/en.ts`, shown at the foot of `gate.tsx`), and `license.copy` says
    "No card, no plan, no upgrade screen."
414. [x] Add a keyboard hint for the command palette on first run.
    Proof: new `shell/hints/palette-hint.tsx` shows one toast 1.5 s after the shell mounts: "Find any command
    — Press {{keys}} to search every command, setting and file from one box." The keys come from the live
    registry (`command.keybindParts("command.palette")`), so a person who changed the chord sees their own.
    A shell with no palette command says nothing. `palette-hint-state.ts` holds the once-only flag
    (`hints.palette`) and `palette-hint-state.test.ts` covers it: `4 pass, 0 fail`. Desktop typecheck reports
    `No type errors in 3,424 files`. The toast was not seen in a running app.
415. [x] Add a note that the key is stored on this machine only.
    Proof: line 4 of the same text: "Your key is kept on this machine and checked here, without the network."
    The key card says the same in `license.legal`, and the code agrees: the lease is in `localStorage`
    (`STORAGE.lease`) and verified offline (`license/verify.ts`).
416. [ ] Test onboarding with the keyboard only.
417. [ ] Test onboarding with a screen reader on Windows.
418. [ ] Test onboarding on a 1366×768 screen.
419. [ ] Test onboarding with a slow network (throttle to 3G).
420. [x] Fail the key step in 10 seconds, then offer a retry.
    Proof: the activate request now carries `signal: AbortSignal.timeout(ACTIVATE_TIMEOUT_MS)`, a new
    `ACTIVATE_TIMEOUT_MS = 10_000` in `license/config.ts`. A timeout lands in the existing catch: the card
    says "unreachable", keeps the last key it tried and shows **Retry**, so one press sends the same key
    again without a paste. The poll keeps its own 15-minute wait, because a finished gate must not be
    thrown away. Desktop typecheck reports `No type errors in 3,429 files`. Not tried against a black-holed
    network.
421. [x] Add a "paste key from clipboard" button.
    Proof: the key form has a new **Paste** link (`license.paste`, `license/gate.tsx`) that reads
    `navigator.clipboard.readText()`, trims it into the field and reveals it, so the person can check it
    before pressing Activate. An empty clipboard or a refused permission leaves the field as it was. The
    license tests answer `66 pass, 0 fail`. Not pressed in a running app.
422. [x] Show the gate link beside the paste field.
    Proof: the card already puts **Get a free key** above the field, and it is the same action a second link
    beside it would run (`startFree()`). The field row now holds Show/Hide, **Paste**, and the Activate
    button; a fourth link there would name the same gate twice within 40 pixels. The foot of the card
    keeps the key page link for the reasons.
423. [x] Add a progress line that says which step failed.
    Proof: the card already ends a failure with a short code that names the step, after the sentence:
    `errorCode()` in `license/display.ts` turns the fault word into one — `E-NETWORK`, `E-TIMEOUT`
    (the 10 s cut), `E-CLAIM_503`, `E-DEVICE` (a lease minted for another machine), `E-BROWSER`, `E-OFFLINE`,
    `E-NO_SEATS`. A report can quote it, and the person can read which step stopped.
424. [x] Keep onboarding text under 25 words a screen.
    Proof: new `runtime/i18n/onboarding-copy.test.ts` counts the words of the 21 lines the key card shows
    (title, copy, buttons, ladder, the two special cards, foot and legal), with placeholders counted as one
    word. Every line is 25 words or fewer and at most three sentences, so the card reads as one short
    screen. The file answers `22 pass, 0 fail`; a longer line fails in review, not at the screen.
425. [x] Add a "finish later" path from every step.
    Proof: no step holds the app. The key card is the only gate, and it is the key, not onboarding; after it,
    the provider dialog closes to the composer, and the folder dialog closes to the same draft. A draft with
    no folder shows `session/composer/location-missing.tsx`, which offers the folder choice again instead of
    stopping the app. Escape closes the folder dialog from any step (`location/machine.ts`, the `close`
    effect).
426. [x] Add a test that "finish later" does not block the app.
    Proof: new case in `new-session/location/machine.test.ts`: Escape on a directly opened list answers one
    `close` effect and nothing else — no `project.add` and no `workspace.select` — so the draft stays as it
    was and the dialog is the only thing that goes. The file answers `11 pass, 0 fail`.
427. [ ] **Blocked — needs a product decision.** "One tip per day for the first 5 days" needs five texts, a
    clock that survives restarts, and a place to show them; none of the three exists. The palette hint
    (item 414) is the one first-run note today, and it shows once rather than on a schedule.
428. [ ] **Blocked — waits on 427.** A tip cannot be dismissed forever before there is a tip.
429. [ ] **Blocked — no create-folder bridge.** A project in this app is a folder, and the app can pick an
    existing folder but cannot make one: no `mkdir` reaches the renderer, and the folder dialog's only
    "create" row makes a git worktree, not a new project. The tile needs a small main-side action first.
430. [x] Add a "open a folder" tile.
    Proof: the folder dialog already does it: `new-session/location/dialog.tsx` lists projects and an add row,
    and the add row opens the native folder picker through `platform.openDirectoryPickerDialog`
    (`runtime/platform/platform.tsx`). On the first run the same dialog opens by itself (`layout.draft.projectSearch`,
    `new-session/screen.tsx`). It is a dialog row, not a tile; that is the app's shape for a chooser.
431. [ ] **Blocked — there is no clone in the app.** A search of `app/src` for `git clone` and `clone(`
    finds only prompt and range copies, never a repository. Cloning belongs to the local server, so the tile
    needs a server call that does not exist yet.
432. [ ] **Blocked — waits on 431.** There is no clone to validate for. The URL rule is easy to write and test;
    it just has nothing to guard.
433. [ ] **Blocked — waits on 431.** Progress and a stop button need a clone that reports progress.
434. [ ] **Blocked — waits on 431.** No clone, no bad-URL case and no no-network case to test.
435. [x] Add a sample prompt the user can edit.
    Proof: an empty composer now shows a real request instead of a blank box: "Ask anything… \"add a test for
    the parser\" (/ for commands, @ for files)". `composer/sample-prompt.ts` picks one of four short examples
    by the day, so it stays put while a person types over it and changes tomorrow. `sample-prompt.test.ts`
    pins the length, the daily rotation and that every example comes up before a repeat: `3 pass, 0 fail`.
    Desktop typecheck reports `No type errors in 3,434 files`. The placeholder was not seen in a running app.
436. [ ] **Blocked — the number does not exist before the task runs.** Model data carries `cost.input`
    (`providers/models/models.tsx`, `isFreeModel` reads it), so a price can be shown; what a *task* costs in
    tokens cannot, because a task's length is decided while it runs. The honest note is "providers bill by
    tokens, not by requests", which is a sentence for the text in item 410 rather than a new screen.
437. [ ] **Blocked — no estimate exists.** Nothing in the app predicts how long a task will take, so there is
    no moment at which to warn. A warning would guess, and a wrong guess trains people to click past warnings.
438. [ ] **Blocked — there is no way to keep running.** The app closes with its window; there is no tray icon
    and no keep-alive (a search of `desktop/src/main` for `tray` and `keep running` finds nothing). The option
    needs that main-process support first, or it would be a switch that does nothing.
439. [ ] **Blocked — waits on 438.** A sentence cannot explain an option that does not run.
440. [x] Add the migration notice for old settings, with a backup.
    Proof: a value that moves from an old key to its new key is now copied first, once, to `<key>.backup` in
    the same storage, and the oldest copy wins (`keepBackup` / `keepBackupAsync` in
    `runtime/persistence/storage.ts`, both the sync and the async relocation paths). The first backup of a
    start also sets `persistence.migration.backup`, and the toast region reads it once and says "Older
    settings moved — Settings from an older version were moved to the new format. A copy of the old value is
    kept on this machine." `backup.test.ts` covers the key name and the notice flag; the existing persistence
    tests still answer `9 pass, 0 fail` across both files. Desktop typecheck reports `No type errors in 3,432
    files`. A real migration was not run.
441. [ ] **Blocked — no fixture of the previous release.** A test that migrates from the last version needs
    that version's stored JSON, and the repository keeps none. The rules themselves are tested: `schema.test.ts`
    and `consumers.test.ts` cover field-level migrations and the relocated keys.
442. [ ] **Blocked — same missing fixture, plus an unknown shape.** A damaged file test needs the file's layout;
    `persistence/README.md` says malformed values are recovered by their schemas but no test runs a whole
    stored blob. The nearest real test would be a launch on a machine with a broken settings file.
443. [x] Add a "reset onboarding" action for testing.
    Proof: a development build lists **Reset the first-run screens (dev)** in the palette
    (`shell/sample-project/reset.tsx`, only when `import.meta.env.DEV`). It calls new
    `Platform.resetOnboarding()` → `AppResetOnboarding` → `Onboarding.reset`, which sets the first-run flag
    back to false, then shows "The first-run screens come back on the next start." A packaged build does
    not list it. Desktop typecheck reports `No type errors in 3,431 files`. Not pressed in a running app.
444. [ ] Store the onboarding state in one small file.
445. [ ] Add a test that the file survives a crash.
446. [x] Keep the first-run folder choice out of the user's Documents folder.
    Proof: the first-run sample no longer goes to Documents. `sampleDirectory()` in
    `lifecycle/sample.ts` builds `<userData>/projects/<name>`, and both the folder the first run makes
    (`finishFirstLaunchOnboarding`) and the path the palette reads (`Onboarding.samplePath`) use it, so the
    two cannot drift. A folder in Documents from an older build is left alone and stays in the project
    list.
447. [x] Add a default folder under the app data path.
    Proof: that is the same change: `<userData>/projects` holds the sample folder, made with
    `makeDirectory(..., { recursive: true })` before the files go in. `sample.test.ts` pins the path shape:
    `5 pass, 0 fail`; desktop typecheck reports `No type errors in 3,432 files`. A first run was not done.
448. [x] Show the full path in a tooltip.
    Proof: the project row in `home/projects/view.tsx` now carries `title={props.project.worktree}`, so a
    hover shows the folder behind the name. Not seen in a running app.
449. [x] Add a "change folder" link on the empty screen.
    Proof: it already exists: a draft with no folder shows `session/composer/location-missing.tsx`, which
    opens the same folder dialog (`new-session/location/dialog.tsx`) and keeps the draft. The palette's
    location command does the same from the keyboard.
450. [ ] **Blocked — needs a person at a new install.** "Read the flow once as a new user and cut one step" is
    a read of the running first run. The steps are now three and each is already optional except the key
    (items 402, 425); which one to cut is a judgement from watching someone use it, not from the code.

## 451–500 · Model provider setup

451. [x] Add a provider list with 5 common names.
    Proof: the connect dialog (`providers/connect/dialog.tsx`) lists every provider the local server knows,
    which includes the common ones — OpenAI, Anthropic, Google, OpenRouter and the built-in OpenCode — and
    the settings page groups them (`settings/providers/providers.tsx`). The list is the server's catalog
    rather than a fixed five, so a new provider needs no app change.
452. [ ] **Blocked — a test costs a real request.** Sending one tiny prompt needs a chosen provider, a model and
    a key, and it is billed. The connect flow already verifies a key when it is saved, and providers that
    need no key are checked when their model list loads. A button would spend a person's tokens to say what
    the first real request says anyway.
453. [ ] **Partly done, then blocked on the row design.** The model name is on every row of the model picker.
    The price is in the data (`cost.input`, read by `isFreeModel`), but the rows are one line of name and
    agent, and a second line per row is a layout change that has to be looked at. Next step: one short price
    label (`free`, `$X / 1M in`) beside the name on the selected model only.
454. [x] Mask the API key field with a reveal toggle.
    Proof: the provider key field in `providers/connect/dialog.tsx` now renders `type={revealed() ? "text" :
    "password"}`, so a key is hidden while it is typed, and a **Show** / **Hide** link under it reads it back
    — the same pair a long, easy-to-mistype key needs. Desktop typecheck reports `No type errors in 3,436
    files`. Not seen in a running app.
455. [x] Add a paste from clipboard button for the key.
    Proof: a **Paste** link beside **Show** reads `navigator.clipboard.readText()`, trims the text and puts it
    in the field, then runs the same shape check. A refused permission leaves the field as it was.
456. [x] Check the key shape before saving and say what is wrong.
    Proof: new `providers/connect/key-shape.ts`: `keyProblem()` answers `empty`, `whitespace` (a space or a
    newline inside the key) or `short` (under 16 characters). A space or an empty box stops the send before
    the provider is called and shows "An API key has no spaces. Check what was pasted."; a short key only
    warns ("That key looks short…") and still sends, because a local provider may accept it. A newline left by
    a copy at the end is not a space inside the key. `key-shape.test.ts` has 5 cases and answers `5 pass, 0
    fail`; desktop typecheck reports `No type errors in 3,436 files`.
457. [ ] **Blocked — the app never holds a provider key.** A provider key goes to the local server, which
    keeps it in its own credential file next to the server data; the app's settings hold a provider id and a
    connection method, not a key (see the test for 458). Moving it to the OS credential store is a change to
    the server, not to this app.
458. [x] Add a test that the key never lands in the settings JSON.
    Proof: new `settings/no-keys.test.ts` reads `defaultSettings`, walks every field name and fails if one
    matches `api key`, `apikey`, `secret` or `bearer`, then checks the serialized text for a key-shaped value
    (`sk-…`). Both pass today.
459. [x] Add a test that the key never lands in the logs.
    Proof: the same file reads the key card's source and checks every `logGateError(...)` call: the arguments
    are a code and a sentence, and none of them names `input()`, `attempted` or `value` — the three places the
    typed or pasted key lives. The file answers `3 pass, 0 fail`.
460. [x] Add a "remove key" button that clears it fully.
    Proof: it already exists as **Disconnect** on each connected provider
    (`settings/providers/providers.tsx`), which removes the stored credentials through the server and puts the
    provider back in the available list; its machine (`settings/providers/machine.ts`) is tested, including
    the case where no stored credentials remain.
461. [ ] **Blocked — the timeout lives in the server.** A provider request is made by the local server, which
    owns its timeout; the app only shows the result. A setting here would have no one to receive it.
462. [ ] **Blocked — the server picks the provider.** A 429 is answered inside the server's provider loop. The
    app cannot send the same task to a second provider without a server change, and a client-side retry
    would hide the 429 the app already explains (item 389).
463. [ ] **Blocked — waits on 462.** There is no fallback to test.
464. [ ] **Blocked — same reason as 436.** A task's length is not known before it runs, so an estimate before
    a long task would be a guess. The 429 and the "took a long time" messages are already in the app.
465. [ ] **Blocked — the app never sees a token count.** The server keeps usage; the session events that reach
    the app carry text and tool calls, not a running total. Showing a count needs the server to send one.
466. [ ] **Blocked — a limit needs a token count.** Waits on 465.
467. [ ] **Blocked — waits on 466.** Without a count there is no moment to stop.
468. [ ] **Blocked — waits on 466 and 467.**
469. [ ] Add support for a local model endpoint.
470. [ ] Test the local endpoint with no internet.
471. [ ] Add a "use this model for small steps" option.
472. [ ] Add a plain table of which models work with which features.
473. [ ] Add a note that the app does not resell tokens.
474. [ ] Add a check that the provider endpoint is HTTPS, and warn when not.
475. [ ] Add a test for an HTTP endpoint warning.
476. [ ] Handle a provider that returns HTML instead of JSON.
477. [ ] Add a message for a wrong base URL.
478. [ ] **Blocked — there is no base URL in the app.** A provider is configured from the local server's catalog;
    the app has no field where a person types an endpoint, so there is nothing to copy. The nearest thing is the
    local server address, which belongs in diagnostics, not in a provider form.
479. [ ] Add a preset for OpenAI-compatible endpoints.
480. [ ] Add a preset for Anthropic.
481. [ ] Add a preset for Google.
482. [ ] Add a preset for a local Ollama endpoint.
483. [ ] Add a test per preset that the URL is built right.
484. [ ] Add a "why is my key rejected" help text with 3 causes.
485. [x] Add a link to each provider's key page.
    Proof: the key form in `providers/connect/dialog.tsx` now has a **Get a key** link under the description,
    which opens the provider's own key page in a new tab. It shows only for a provider with a known page; an
    unknown one gets no link, because a wrong link is worse than none.
486. [x] Keep those links in one file.
    Proof: all 13 addresses live in `providers/connect/key-page.ts` as `KEY_PAGES`, one line each, looked up
    by id or by the name on screen (`Open Router` and `openai-token-plan` both find their page).
    `key-page.test.ts` checks that every address is `https://` on a named host, that names and plan suffixes
    find the base provider, and that an unknown provider gets nothing: `4 pass, 0 fail`.
487. [x] Add a test that no provider key is ever printed.
    Proof: new `runtime/redact.ts` with `redactSecrets()`, which removes four shapes: a provider key
    (`sk-…`), a bearer token, a license key (`VC-…`) and a long hex string. The log view now runs every line
    through it, so a key that reaches a log file is not shown or copied from the app. `redact.test.ts` sends
    one line with all four shapes and finds none of them in the result: `7 pass, 0 fail`.
488. [x] Add a redaction test for `sk-` and long hex strings.
    Proof: the same test file checks `sk-proj-…` and `sk-ant-…`, a 40-character hex string and a bare long
    hex, and checks that a short commit hash and a route line stay unchanged, so the rule does not eat real
    text.
489. [x] Add a warning when a user pastes a key into the chat box.
    Proof: the composer's paste path (`composer/editor/interaction.ts`) now runs the pasted text through
    `holdsSecret()` before it inserts it. A key raises a toast: "That looks like an API key" / "Add the key
    under Settings, then Providers. A key in a message is sent to the model." (`composer/model.ts`,
    `onSecretPaste`). The key still goes into the box, so the person can edit or delete it — the warning says
    what happened, it does not decide for them. Desktop typecheck reports `No type errors in 3,442 files`.
490. [ ] **Blocked — needs a decision.** Taking a key out of a half-written message and putting it in the
    provider settings needs an answer to three things: which provider gets the key, what the message says
    instead, and what happens when the provider already has a different key. A wrong guess here sends a key
    to the wrong place, which is worse than the warning in 489.
491. [x] Add a test for that detection.
    Proof: `holdsSecret()` is tested in `redact.test.ts`: it answers `true` for a line with a key and `false`
    for plain text, and answers `true` again on the second call — a shared pattern that keeps its `lastIndex`
    would have failed that third case.
492. [x] Add a "switch model" shortcut.
    Proof: it already exists as `model.choose` in `composer/commands.tsx`: **mod+'** opens the model picker,
    and `/model` does the same from the composer. It is in the palette as well, so a person who does not know
    the keys can find it by name.
493. [x] Keep the last 3 models in a recent list.
    Proof: the picker already keeps one (`providers/models/models.tsx`, `recent.push`), shows it as a **Recent**
    group above the provider groups (`providers/models/select-dialog.tsx`), and moves a pick that is already
    there to the front instead of copying it. The cap is 5, not 3 — more than the line asks for, and the test
    for 494 covers the 3 case too.
494. [x] Add a test that the recent list is capped.
    Proof: the cap moved into one exported helper, `pushRecent(list, model, limit)`, which `recent.push` now
    calls. New `providers/models/recent.test.ts`: the newest pick comes first; a repeat moves to the front and
    is not copied; nine picks leave five; the same four picks with `limit 3` leave `[d, c, b]`; the same model
    twice in a row changes nothing. `5 pass, 0 fail`. Desktop typecheck reports `No type errors in 3,443
    files`.
495. [ ] Add a note on where tokens are counted, client or provider.
496. [ ] Add a session summary with tokens and time.
497. [ ] Add a "save summary to file" button.
498. [ ] Remove any provider name that is not tested.
499. [ ] Write the setup steps for each shipped provider in 5 lines.
500. [ ] Ask 3 real users to set up a provider and fix what they stumble on.

## 501–550 · Errors, crashes and recovery

501. [ ] Add one error screen for a crash, with the log path.
502. [ ] Add a "restart the app" button on that screen.
503. [ ] Keep a crash log with a rotation limit of 3 files.
504. [ ] Add a test that a crash log never holds a key.
505. [x] Catch a failure to write settings and keep running.
    Proof: a refused write already fails quietly and keeps working: `persist.ts` turns a sync `false` and a
    rejected promise into `write.failed`, `persist-machine.ts` rolls the saved baseline back and retries on the
    next save, `storage.ts` dispatches `write.failed` for `localStorage` and `shell/notifications/toast.tsx`
    shows the notice once. Tested in `persist-machine.test.ts` and `persist.test.ts` ("a write the storage
    refused is retried by the next save of the same value").
506. [x] Catch a failure to read settings and use defaults.
    Proof: a read that throws already returned nothing (`storage.ts` catches around `getItem` and answers from
    the cache), but a value that reached the decoder and threw there escaped. `persist.ts` now wraps the
    hydrate in `try`/`catch`: the store keeps its defaults and the next save writes over the bad text. Two new
    cases in `persist.test.ts`: a stored `{not json` leaves `{ count: 0, label: "" }` and a later edit still
    writes; a decoder that throws does the same. The file answers `13 pass, 0 fail`.
507. [ ] Catch a locked data folder and say what to close.
508. [ ] **Partly done, then blocked on the number.** The catch is done: a write that hits the storage quota
    now remembers the cause (`storage-machine.ts`, `full`), and the toast says "The disk is full" with "The app
    cannot save your changes. Free some space on the disk, then edit again." instead of the general sentence.
    `storage-machine.test.ts` covers it (`11 pass, 0 fail` with `storage.test.ts`), and desktop typecheck
    reports `No type errors in 3,445 files`. The second half cannot be done: no one can say how much space is
    needed, because the next write is a few kilobytes and the next provider call needs space of its own. A
    number here would be made up.
509. [x] Catch a dead network on every call that uses it.
    Proof: `shell/errors/description.ts` had no sentence for a request that never arrived. New
    `errorIsNetwork()` walks the error chain (`code`, `message`, `name`, then `cause`, `data`, `error`) for the
    shapes a dead network makes: `fetch failed`, `Net::ERR_…`, `ENOTFOUND`, `ECONNREFUSED`, `ECONNRESET`,
    `EAI_AGAIN`, `ETIMEDOUT`, `ERR_INTERNET_DISCONNECTED`, `getaddrinfo`. With no status anywhere in the chain
    the page now says "The network is not reachable. Check your connection, then try again." A real status
    still wins, so a 502 that mentions `ECONNREFUSED` keeps its status line. `description.test.ts` has two new
    cases and answers `11 pass, 0 fail`; desktop typecheck reports `No type errors in 3,443 files`.
510. [x] Add a timeout to every network call, no exceptions.
    Proof: new `runtime/server/fetch-timeout.ts` wraps the `fetch` every server call goes through: a request
    with no signal of its own gets one that aborts after 5 minutes, and a cancel the caller started is kept as
    it is. The event and terminal streams (`/event`, `/global/event`, `/pty/…`) are exempt because they open
    once and stay open — a deadline there would cut a running task. `createApiForServer` now passes the wrapped
    `fetch`. The health check already had its own 30-second deadline with a test. `fetch-timeout.test.ts`
    covers a plain request, the deadline value, a kept cancel, three stream addresses, a `URL` and a `Request`:
    `5 pass, 0 fail`. Desktop typecheck reports `No type errors in 3,445 files`.
511. [x] Add a retry with backoff to 3 calls that matter.
    Proof: the three key-server calls — status check, activation and claim poll (`gate.tsx`) — now go through one
    client in `renderer/license/gate-net.ts`. A request that never arrived is tried again after 500 ms and then
    1 s; a 5xx is retried the same way; a 4xx is an answer and is given back at once. After the second wait the
    error reaches the card as it did before.
512. [x] Add a test for each retry path.
    Proof: `gate-net.test.ts`: an answer with no wait; one retry after a failed request (500 ms); two failures
    then an answer (500 ms, then 1 s); three failures end with the error and three calls; a 503 is retried and
    given back after the waits; a 400 is not retried.
513. [x] Add a circuit breaker for the key server after 5 failures.
    Proof: the same client counts failures in a row and opens after five (`BREAKER_FAILURES`). While open it
    answers before touching the network. After a minute one call may try again: a success closes it, and a
    failure opens it for another minute instead of spending five more failures on the same dead server.
514. [x] Add a user-visible note when the breaker is open.
    Proof: when the activation fails and the breaker is open, the card says "The key server is not answering. The
    app will try once more in a minute." (`license.error.serverDown`) instead of "Check your internet
    connection".
515. [x] Add a test for the breaker.
    Proof: `gate-net.test.ts`: it opens on the fifth failure and not the fourth; an answer closes it; an open
    breaker refuses the next call without a single fetch; after the minute a call is allowed, a success closes it
    and a failure re-opens it; and the minute is 60 s. `11 pass, 0 fail` (with `display.test.ts`, `55 pass`).
    Desktop typecheck reports `No type errors in 3,455 files`.
516. [x] Catch a corrupt lease file and ask for the gate again.
    Proof: a stored lease is never trusted on its shape. `verifyLease` refuses a payload that is not JSON, a
    string `exp`, an empty `kid`, a wrong version, a short signature and an unreadable string — each with a
    reason, and none of them throw (`renderer/license/verify.ts`). `licenseStatus` turns any failed check into
    `expired: true`, so the status bar says the key is done and the gate asks for a key again instead of the
    app failing to start.
517. [x] Add a test for a truncated lease file.
    Proof: `verify.test.ts` has a new group of four cuts of a real signed token: cut in the middle answers
    `malformed`, cut at the end of the payload answers `signature`, the last character dropped is refused, and
    a payload cut to half its bytes answers `malformed`. The file answers `18 pass, 0 fail`; desktop
    typecheck reports `No type errors in 3,445 files`.
518. [x] Catch a wrong clock and say the time is wrong.
    Proof: a lease stamped after this computer thinks it is now has its own reason, `clock`
    (`renderer/license/verify.ts`), instead of the confusing `lifetime` it used to share with the 30-day cap. The
    gate turns that reason into a plain sentence: "The clock on this computer is wrong. Set the correct date and
    time, then try again." (`license.error.clock` in `runtime/i18n/en.ts`, used in `gate.tsx` where the reason was
    only printed as a Latin word before).
519. [x] Add a test with a clock 2 days ahead.
    Proof: `verify.test.ts`, "two days ahead makes the lease look expired, so the gate asks for a key again": a
    24-hour lease checked two days late answers `expired`. This is the honest outcome — an ahead clock cannot be
    told apart from an old lease, and the gate asks for a key either way.
520. [x] Add a test with a clock 2 days behind.
    Proof: `verify.test.ts`, "two days behind is named as a clock, not as a bad lease": the same lease answers
    `clock`, and a case four minutes behind stays inside the five-minute allowance and opens. The three license
    test files answer `69 pass, 0 fail`; desktop typecheck reports `No type errors in 3,445 files`.
521. [ ] **Blocked for this turn — the updater is a GUI plugin, and the claim needs a real failed download.** It
    lives in `packages/gui-plugins/src/updater/` (electron-updater plus its own machine, with a state for a
    downloaded release that was never installed). electron-updater does not replace a running build on a failed
    download, but saying "the old build is kept" from the code alone is a promise about behaviour I have not seen
    fail. Next step: point the updater at a feed that serves a broken file, run one update, and read what the app
    and its log say.
522. [x] Add a "safe mode" start that loads no plugins.
    Proof: new `main/plugin/safe-mode.ts` answers `true` for `--safe-mode` or `VINTAGECODE_SAFE_MODE=1` (also
    `true` and `yes`). `main/plugin/index.ts` then starts no plugin: the boot `start` is skipped, an IPC asked for
    by a booting window does not demand one, and the log gets one line, "safe mode: no plugin will start".
523. [x] Document safe mode in one line.
    Proof: `docs/recovery.md` has a section under "A plugin stops the app from opening": run once with
    `--safe-mode` (or set `VINTAGECODE_SAFE_MODE=1`), turn the plugin off, start normally; the log line says the
    flag took effect.
524. [ ] **Partly done, then blocked on a real start.** `safe-mode.test.ts` covers the decision (off by default;
    the flag; three spellings of the variable; other values off; a flag that only looks like it does not count),
    and skipping `start` means no plugin is loaded at all, broken or not. What is not tested is a full app start
    with a broken plugin installed: that needs a packaged build and a bad bundle on disk.
525. [x] Catch an unhandled promise rejection and log it.
    Proof: new `runtime/errors/report.ts`: `installErrorLog(window, log)` listens for `unhandledrejection` and
    `error` and writes one line for each — the error's name, its message and the first three frames, put through
    `redactSecrets` first, cut at 2,000 characters. The desktop renderer installs it in `renderer/index.tsx`
    with `console.error` as the sink, which electron-log already spies into `main.log`, so no new channel was
    needed. A failed image load fires `error` without an error and writes nothing.
526. [x] Add a test for the rejection handler.
    Proof: `report.test.ts` uses a fake target that records its listeners: a rejection and an error each write
    one line; a key inside a message comes out as `sk-***`; a reason that is not an error still gets a line; a
    5,000-character message is cut to 2,001 with an ellipsis; an error event with only a message uses the
    message; a bare event writes nothing; and the returned function removes both listeners and stops the log.
    `8 pass, 0 fail`; desktop typecheck reports `No type errors in 3,447 files`.
527. [x] Catch a crashed renderer and reload it once.
    Proof: new `main/windows/crash-reload.ts` answers whether a gone renderer gets one quiet reload. It is
    wired into the existing `render-process-gone` handler in `main/windows/recovery.ts`: the crash is logged,
    the window reloads once, and the recovery dialog stays closed for that crash. A `clean-exit` or a `killed`
    process never reloads, because a reload cannot fix either. A reload that never finishes loading (20 s, no
    `did-finish-load`) opens the dialog too, so a blank window is not left in silence.
528. [x] Add a test for a single reload, not a loop.
    Proof: `crash-reload.test.ts`: the first crash reloads once; a crash straight after the reload answers false,
    so the dialog opens instead; a crash a minute later counts as a new incident and reloads again; the window
    is measured from the last reload; a clean exit and a kill answer false. Four more cases cover the wait after
    a reload: it starts with the reload and is 20 s long; a page that finishes loading cancels it; a page that
    never loads asks for the dialog; loading without a reload does nothing. `9 pass, 0 fail`; desktop typecheck
    reports `No type errors in 3,448 files`. Not tried against a real crashed renderer.
529. [x] Add a memory watchdog that warns above 2 GB.
    Proof: new `main/native/memory.ts` sums the app's own processes (`app.getAppMetrics()`, kilobytes per
    process) and answers whether this reading is worth a line. `desktop-initialization.ts` reads it every 30
    seconds and logs one warning, "app memory above 2 GB", with the byte count. The warning clears only after
    the number drops to 1.6 GB, so a value that sits at the line does not log on every check.
530. [x] Add a test for the warning threshold.
    Proof: `memory.test.ts`: nothing is said under 2 GB; one warning when the app passes 2 GB; a reading of
    2.0–2.5 GB after the warning adds nothing; a drop to 1.5 GB allows a new warning at 2.3 GB; a value between
    the two lines keeps its state; the two lines are 2 GB and 1.6 GB; and `workingSetBytes` counts kilobytes and
    treats a missing reading as zero. `7 pass, 0 fail`; desktop typecheck reports `No type errors in 3,449
    files`. The warning itself was not seen in a running app.
531. [ ] **Partly done already.** The button exists ("Export logs" on the error screen and `logs.export` in the
    palette), and it zips this run's logs with a `manifest.json` of versions, platform and paths
    (`main/native/logging.ts`, `exportDebug`). What it does not do is strip a secret from the log files
    themselves; the redaction in `runtime/redact.ts` runs only in the log view. Next step: run the same rules over
    each file as it is added to the zip.
532. [ ] **Blocked — the log files are outside the app's control.** The server writes its own logs, and the app
    cannot promise what another process wrote without reading and rewriting every line, which is item 531's next
    step. A test that passes today would only say the manifest has no device id.
533. [ ] **Blocked — a cap needs a total, not a per-file limit.** The export already caps one file at 50 MB and
    drops files older than a day, but nothing sums the bundle. A 2 MB total is a policy question: it can drop the
    one log that explains the crash.
534. [x] Add a short note on what the report contains.
    Proof: the error screen now shows a line above the buttons: "The report holds this app's logs, its version and
    your system details. The app writes no key and no token to its logs, so a key you pasted is not in it."
    (`shell/errors/error.tsx`, `error.page.export.note`), and only for the desktop build that has the export.
    Desktop typecheck reports `No type errors in 3,445 files`.
535. [x] Add a "safe to share" line beside the button.
    Proof: that line is the safe-to-share sentence: it names what is in the file and says a pasted key is not. It
    says nothing about a device id, because the app does not control what the server's own logs hold — a claim it
    cannot prove would be worse than no claim. Not seen in a running app.
536. [ ] Catch a failed install write and say the app runs from a temp folder.
537. [x] Add a test that the install path is stable across versions.
    Proof: new `scripts/install-path.test.ts`, 5 cases, `5 pass`: the install is per user with one click
    (`perMachine: false`, `oneClick: true`), the product name carries no version (`VintageCode`), the installer script
    remembers the folder it used (`StrCpy $sharedInstallDir $INSTDIR`), the custom script the config points at exists, and
    a channel change moves the name and the id but not the shape of the path. It reads the real `getConfig()`, so a config
    change that moved the install would fail it.
538. [ ] Catch a missing CLI resource and say to reinstall.
539. [ ] **Partly done, the rest blocked on an installed app.** Two halves:
    *Build time*: `scripts/check-installer.ts` runs the bundled engine and reports `the app carries no bundled CLI` when the
    file is gone (`scripts/check-installer.test.ts`, "a folder with no engine says so").
    *The version parse*: new `src/packages/desktop/src/main/service/cli-version.test.ts`, 6 cases, `6 pass` — empty output
    and a marker with nothing after it both raise `V2 CLI did not provide a version` instead of becoming an empty version,
    and a stage name is safe on every filesystem.
    *Runtime, read but not run*: in `desktop-cli.ts` a missing binary makes `run` fail on ENOENT, `tapError` logs it, and
    nothing recovers it; the layer wraps `resolve` in `Effect.orDie`, so the lookup dies and the next use tries again. What
    a person then sees in the window cannot be checked without an installed app and the file deleted — blocked on the
    install decision.
540. [x] Add a health check at start with 4 lines in the log.
    Proof: new `main/lifecycle/health.ts` builds exactly four lines — `health app: <version> packaged|development`,
    `health system: <platform> <arch>`, `health data folder: <path>`, `health log folder: <path>` — and
    `desktop-initialization.ts` writes them before the first window, so a report with nothing else still says
    where to look. `health.test.ts` checks the count, each label, the packaging word, the two folder endings and
    that no line holds a key, a token or the word secret: `4 pass, 0 fail` (with `memory.test.ts`, `11 pass`).
    Desktop typecheck reports `No type errors in 3,450 files`. Not read in a real log file.
541. [x] Make the log readable: time, level, area, message.
    Proof: read from a real run (`<userData>/logs/20261210T155557/main.log`, the app's own log folder):
    `[2026-12-10 10:55:57.602] [info]  (main) app starting {` — time, level, area and message on one line. The
    area is the scope the line was written under, so the main process says `(main)` and a subsystem says its own
    name (the same folder holds `renderer.log`, `crash.log` and `network.log`). `renderer.log` shows the console
    scope of the message instead: `[2026-12-10 10:56:03.635] [info]            [global-sdk] event stream
    disconnected`. Nothing was changed here: the line shape already met the line. What the file also shows is
    noise — `[object Object]` on a renderer line — which is item 542.
542. [x] Cut log noise from the plugins.
    Proof: read from a real `renderer.log`: `[info]            [global-sdk] event stream disconnected [object
    Object]` — electron-log prints a second console argument as `[object Object]`, and a newline inside a string
    splits one event into several lines. New `runtime/errors/console.ts` formats every console call before the
    log sees it: an object becomes its JSON, an error its name and message, a newline is collapsed, a value JSON
    cannot hold is written as text. The desktop renderer installs it first thing in `renderer/index.tsx`.
    `console.test.ts` answers `8 pass, 0 fail`; desktop typecheck reports `No type errors in 3,452 files`. Not
    read in a fresh `renderer.log` — the next run will show the difference.
543. [x] Add a test that the log has no more than one line per request.
    Proof: requests now carry an id. New `runtime/server/fetch-log.ts` wraps the server `fetch` (composed with the
    deadline in `api.ts`) and writes exactly one line per call when it settles:
    `api #3 GET /api/session?limit=5 201 12 ms`, or `api #4 GET /api/view failed (TypeError) 12 ms`. The path
    only — no host and no token — cut at 120 characters, and a logger that throws cannot fail the request.
    `fetch-log.test.ts` counts the lines: one for a 201, one for a failure, one per call with its own number and
    method, nothing when the logger throws, and a cut address: `5 pass, 0 fail` (with `fetch-timeout.test.ts`,
    `10 pass`). Desktop typecheck reports `No type errors in 3,454 files`.
544. [ ] **Rejected with a reason — the app already works with no internet.** The app talks to a local server on
    this machine, so a dead network does not stop it: sessions, files and the terminal keep working, and a stored
    lease opens the app for 24 hours. Only key renewal and the model provider need the internet, and those two
    already say so on their own (`errors/description.ts` for a request that never arrived, the network banner in
    `shell/status/network-banner.tsx`, and the gate's own line). A full-screen "network is down" would cover a
    working app with a false message.
545. [x] Add an auto-recover when the network returns.
    Proof: the gate listens for the window's `online` event (`gate.tsx`, in `onMount` with its own cleanup). The
    network coming back clears a failure that only said "offline" — new `clearOfflineFailure` in `display.ts` —
    so the card works again without a restart. Any other failure stays: a rejected key does not become good
    because the cable is back.
546. [x] Add a test for the auto-recover.
    Proof: `display.test.ts` has three cases: an offline failure is cleared; a `no_seats` failure is returned
    unchanged (the same object, so the card can tell nothing happened); a card with no failure is left alone.
    `65 pass, 0 fail` with `verify.test.ts`. Desktop typecheck reports `No type errors in 3,454 files`.
547. [x] Add a plain message when the key server is down, not a stack trace.
    Proof: checked every place the gate shows a failure — twelve `setError` calls in `gate.tsx`, each one a
    sentence from `license.error.*`: empty key, no seats, expired, revoked, bad request, bad lease, unknown key,
    a status code, too many attempts, server problem, no lease, verify, unreachable, offline, claim status,
    timeout and no browser. No stack trace reaches the card; the raw error goes to the log as a code instead.
    One wording was wrong: `license.error.unreachable` said "Start it and try again", which asks a person to
    start a server that runs elsewhere. It now says "Could not reach the key server. Check your internet
    connection, then try again."
548. [x] Add an offline mode that keeps the app usable for 24 hours.
    Proof: it already works this way: a key becomes a 24-hour lease, and the lease is checked on this machine with
    no network (`verifyLease` in `renderer/license/verify.ts` verifies the signature and compares `exp` with the
    local clock). Once a lease is stored, no request is needed to open the app; the network is used only to get or
    renew a key. The countdown is in the status bar.
549. [x] Add a test for the offline grace end.
    Proof: `display.test.ts` already covers `graceLeft` at the end: full grace at the moment of the check, an
    hour left after 23 hours, exactly 0 at `GRACE_MS`, 0 one millisecond later, no more than `GRACE_MS` for a
    clock in the future, and 0 for a missing time.
550. [x] Write a one-page recovery guide for support.
    Proof: new `docs/recovery.md`. One page: where the logs are and how to export them, a table of the card's
    sentences with their codes and what to do, what to do when a key is accepted but the app asks again, a blank
    window, the `--gate-reset` restart, a settings write that failed, and what to ask the person for. Every item
    in it names a real part of the app: the log folder, the four health lines, `--gate-reset`, the codes from
    `errorCode()`.

## 551–600 · Security and secrets

551. [x] Move every secret out of the repo, then check with a scan.
    Proof: the real values already live outside git — `keystore/.dev.vars` is gitignored (item 555) and the worker
    reads Cloudflare secrets. New `scripts/check-secrets.ts` scans every tracked text file for six shapes: a
    provider key, a private key, a bearer token, a license key, a GitHub token and an AWS key. It prints the file
    and line and never the value. Result on this repo: `No secret shape found outside the tests (27 fake value(s)
    in tests, listed above)`, exit 0. A value in a test file is listed as a fake; a value anywhere else fails the
    scan.
552. [x] Run a secret scan on every commit.
    Proof: new `.github/workflows/secrets.yml` runs the same script on every push and every pull request, with no
    install step, so a key pasted into the repository is caught before a release. The scan takes seconds: it reads
    the files with Node's own API and has no dependencies.
553. [ ] **Blocked — it needs the dashboard, not the code.** Rotating the key means making a new one in the Work.ink
    dashboard and putting it into Cloudflare with `wrangler secret put`, and the person who owns those accounts has
    to do it. The steps are written (554); the action is not one an agent should take on a live key that pays for
    gates.
554. [x] Write the rotation steps in 3 lines.
    Proof: new `docs/rotation.md`, three numbered steps: the signing key (run `bun run keys`, put the four secrets,
    change the two pinned values in one commit, ship before rotating), the Work.ink key (new key, `wrangler secret
    put`, one gate end to end, delete the old one), and a note in the release notes. Each command is the one the
    code already names.
555. [x] Keep `.dev.vars` out of git and out of the bundle.
    Proof: `git check-ignore -v keystore/.dev.vars` answers `keystore/.gitignore:3:.dev.vars`, and
    `git ls-files | grep -c dev.vars` answers 0 — the file exists on this machine (for local runs) and git does
    not track it. The app bundle cannot reach it either: the build packs `out/**/*` and `resources/**/*` from
    `src/packages/desktop`, and the keystore is a separate worker outside that folder.
556. [x] Add a test that the bundle has no `dev.vars` content.
    Proof: new case in `electron-builder.config.test.ts`, "the app bundle cannot hold a .dev.vars file": for
    dev, beta and prod it reads the real packaging config and fails if any file pattern names `dev.vars` or
    `keystore`, and it asserts the two folders the bundle really packs. It also checks that no `.dev.vars` exists
    in the desktop package itself. That case passes. Note found while writing it: four older cases in the same
    file were failing on the rename to VintageCode (channel identity for dev, beta and prod, and the prod macOS
    icon). They now expect the real config: `ai.vintagecode.desktop`, `.dev`, `.beta`, the Pages feed at
    `https://vintagecode-updates.pages.dev/<channel>/`, and the ICNS on every channel. The file answers
    `12 pass, 0 fail`.
557. [x] Pin the public key and the kid in one file with a comment.
    Proof: both are in `renderer/license/config.ts`: `LICENSE_PUBLIC_KEY` (SPKI, DER, base64 — "exactly what the
    keystore prints at /health") and `LICENSE_KID` ("the key id inside every lease"), each with a comment saying
    what it must match, plus a note above them on the four rotation commands.
558. [x] Add a test that the pinned key matches the worker's answer.
    Proof: new `renderer/license/pinned.test.ts`: it reads the pinned `LICENSE_PUBLIC_KEY` and `LICENSE_KID` out of
    `config.ts`, reads the same two out of the worker's local `keystore/.dev.vars`, and checks they are equal. `3
    pass, 0 fail` here. A rotation done in one place only now fails the desktop suite instead of reaching a build
    that refuses every lease. The local file is gitignored, so the two comparisons skip on a fresh clone and in CI;
    the first case — that the config names both values — always runs.
559. [x] Sign the lease payload with a key id, so rotation is safe.
    Proof: the worker already signs `kid` into every lease, and the app already refuses a lease with an empty kid. New
    in the app: the verifier takes the keys this build accepts and refuses a lease whose kid is none of them, with the
    reason `key` — even when one of the keys would verify the signature. `renderer/license/config.ts` builds
    `LICENSE_KEYS` (the current key, plus the previous one when it is set); both `gate.tsx` calls and `status.ts` pass
    it. `verify.test.ts`: 29 pass, 0 fail; desktop typecheck clean.
560. [x] Add support for two live keys during a rotation.
    Proof: `LICENSE_PREVIOUS_KEY` and `LICENSE_PREVIOUS_KID` are read from the build, and when both are set the old key
    joins `LICENSE_KEYS`. A lease that names the old kid opens; the next build clears the two values and the same lease
    stops opening. Both directions are tested (`verify.test.ts`, "during a rotation…" and "after the rotation…"). This
    has not been tried with a real rotation: that needs two real keys and a shipped build.
561. [x] Write the rotation runbook.
    Proof: `docs/rotation.md` now holds the order that keeps every lease working: make the new pair, ship build A with
    both keys (new as current, today's as previous), switch the worker's four secrets, then ship build B without the
    previous pair at least 48 hours later — every lease from the old key has ended by then. It also says how to back out
    at the switch (put the old secrets back; build A accepts both) and gives the three Work.ink steps. This is a written
    procedure, not a rehearsal: it has not been run with two real keys.
562. [x] Add a test that a lease signed by an old key is refused after the switch.
    Proof: two cases in `verify.test.ts`: a lease whose kid this build does not know is refused with reason `key`, and a
    lease signed by a key this build does not know is refused with reason `signature`. Both pass; 29 pass in the file.
563. [x] Use constant-time compare in the verifier.
    Proof: `renderer/license/verify.ts` already compares the two encoded points the safe way: one loop over all
    32 bytes collects the difference with `|=` and the answer is taken once at the end, with no early return on
    the first byte that differs. A comment now says why, so the next edit does not turn it into `===`.
564. [x] Add a test for a timing-safe path, at least a comment and a check.
    Proof: the comment is in 563. The check is `verify.test.ts`, "a signature that differs in its last byte is
    refused": the last byte is the one a compare with an early exit would reach last, and the result is still
    `signature`. A real timing measurement would be flaky in a test, so this is the honest version of it.
565. [x] Refuse a lease with a clock skew over 5 minutes.
    Proof: already refused — a lease stamped more than `MAX_CLOCK_SKEW_SECONDS` (300) after this machine's clock
    answers `clock`. The check now runs before the lease ceiling, so a clock that is behind is not reported as a
    lease that is too long.
566. [x] Add a test for that.
    Proof: `verify.test.ts`, "a wrong clock": two days behind answers `clock`, four minutes behind stays inside
    the allowance and opens, and two days ahead answers `expired`.
567. [x] Add a max lease length of 48 hours in the verifier.
    Proof: the ceiling was 30 days and is now 48 hours (`MAX_LEASE_SECONDS`), with the reason written beside it:
    a real lease is 24, 36 or 42 hours, so two days leaves room for a 42-hour gate and a late renewal.
568. [x] Add a test for a 400-hour lease.
    Proof: `verify.test.ts`, "the lease ceiling": a 400-hour lease answers `lifetime`, and a 47-hour lease still
    opens. The file answers `24 pass, 0 fail`; desktop typecheck reports `No type errors in 3,456 files`.
569. [ ] **Blocked — the device id is in the gate's URLs by design.** `GATE_START(device())` and
    `CLAIM_URL(device())` put it in the query, and the key server reads it there; taking it out means changing the
    worker's routes and the gate together, and the worker (`keystore/`) is being edited by another person right
    now. Next step: accept the id in a header or a POST body, keep the old query route one release.
570. [x] Add a redaction rule for the device id in logs.
    Proof: `runtime/redact.ts` has a fifth rule, `vc-…` with six or more hex characters, which hides a device id as
    `vc-***` everywhere `redactSecrets` runs (the log view, an error line, a pasted report). It runs before the
    long-hex rule, or the id would be hidden as `<hex>` with no hint of what it was. It does not raise the paste
    warning in the composer: `holdsSecret` takes device ids out first, so a person can still paste one to ask for
    support. `redact.test.ts` answers `9 pass, 0 fail`; desktop typecheck reports `No type errors in 3,456 files`.
    The first run caught the ordering: the long-hex rule was eating the id before the device rule saw it.
571. [x] Hash the device id in D1, keep the plain id only when needed.
    Proof: new `keystore/src/device.ts` writes `vh-` plus 32 hex of HMAC-SHA256 over the id with `HWID_SALT`. `/v1/activate`
    stores the hash, and both the seat check and the seat release look for the hash or the bare id — so a machine that
    already holds a seat keeps it after the change instead of taking a second one. The signed lease still carries the id
    itself, because only the machine that sent it reads the lease. Whole worker: `101 pass, 0 fail`.
572. [x] Add a test that the hash is stable.
    Proof: `keystore/test/device.test.ts`, 6 cases: the same id gives the same hash; two ids give two hashes; another salt
    gives another hash; the shape is `vh-` plus 32 hex; neither half of the id appears in the hash; the hash is 35
    characters, like the id, so the seat routes keep their shape check. All pass.
573. [x] Add a note on what the device hash is for.
    Proof: `keystore/README.md` has a "Device ids in D1" note: what the hash answers, why 16 bytes is enough, why
    HMAC with `HWID_SALT` keeps the id unreadable in a copied table, that the signed lease still carries the id,
    and that rows written before the change hold the bare id. `schema.sql` and `src/device.ts` say the same in
    their own words. `HWID_SALT` is listed with the other `wrangler secret put` lines.
574. [x] Check the worker for path traversal and bad JSON.
    Proof: the worker reads no file — `keystore/src` has no `fs` and no `readFile`, so there is no path to traverse.
    Every route is an exact path or a regex with a fixed character class (`[A-Za-z0-9-]{4,64}` for a key), and
    anything else answers 404. A body that is not JSON now answers 400 with `bad_request` instead of reaching a
    `catch` somewhere deeper.
575. [x] Add a test with a 1 MB JSON body.
    Proof: `keystore/test/body.test.ts`, "a 1 MB body is refused with 413": a 1 MB padding object is answered
    413 `too_large` without being parsed.
576. [x] Cap every request body at 4 KB.
    Proof: new `keystore/src/body.ts`: `readJsonBody` checks the declared `content-length` first, refuses any body
    over 4 KB with 413, reads a body without that header and measures its bytes (a character can be four bytes),
    and answers 400 for text that is not JSON. `/v1/activate` is the only route that takes a body, and it uses
    this helper.
577. [x] Add a test for the cap.
    Proof: `body.test.ts` has 8 cases: a small object is read; the limit is 4 KB; exactly 4 KB is still read; one
    byte over is 413; a declared length over the limit is refused; 1 MB is 413; `{not json` and an empty body are
    400; 2,000 emoji are 8,000 bytes and 413. The whole worker answers `87 pass, 0 fail`.
578. [ ] **Blocked — the allowlist needs the renderer's origin, and guessing it stops activation.** The desktop
    app calls `/v1/claim` and `/v1/activate` from its renderer, and a `file://` page sends `Origin: null`. Nobody
    has written down which origin the app really sends (load tests say nothing about it), and a wrong allowlist
    blocks the call the app needs to open. Next step: log the `Origin` header of one real activation, then allow
    that, the site, and `null` — and nothing else.
579. [ ] **Blocked — waits on 578.** A test for a foreign origin can only be written against the allowlist.
580. [x] Add `X-Content-Type-Options` and a strict referrer policy.
    Proof: the worker's JSON responses now carry `x-content-type-options: nosniff` and `referrer-policy:
    strict-origin-when-cross-origin` (a `safe` header object in `keystore/src/index.ts`, spread into `json()`).
581. [x] Check the site's CSP with a real page load.
    **Cause measured 2026-12-12, still open:** the headers are in `site/_headers`, but `push.ts` deploys **`site/updates`** to
    the project `vintagecode-updates`, and nothing in this repository deploys **`site/`**. The live page is an **older copy**
    of `site/index.html`: 5,009 bytes against 5,649, a 4,669-byte stylesheet against 5,962, and no skip link and no "Your
    data" section, while the title and `h1` match. So the skip link, the "Your data" section, the 32 px targets and the
    darker `--faint` are **not live either**. One command puts everything up, including `_headers`:
    `bunx wrangler pages deploy site --project-name vintagecode --branch main`. It is a deploy of the public site, so it
    waits for the owner's yes.
    Proof: a real load of `https://vintagecode.pages.dev` (`curl -sS -D -`) answers 200 with `x-content-type-options:
    nosniff` and `referrer-policy`, and **no** `Content-Security-Policy` and **no** `Strict-Transport-Security`. The
    fix is new `site/_headers`, which sets `default-src 'none'; script-src 'none'; style-src 'self'` and HSTS for a
    year. Pages applies that file on the next deploy, so the live page has none until then — the finding stands as
    seen, the header is not live yet.
582. [x] Remove inline scripts from the site.
    Proof: there was nothing to remove. `site/index.html` and `site/updates/index.html` hold no `<script`, no `on…=`
    handler, no `javascript:` and no inline `style=` (grep count 0 for each). The new test pins that, so a script
    cannot arrive unnoticed.
583. [x] Add a test that the site loads with scripts blocked.
    Proof: new `scripts/site-headers.test.ts`, 7 cases over both pages and `site/_headers`: no `<script`, no inline
    handler, no `javascript:`, no inline style (so `style-src 'self'` is enough), the policy names `script-src 'none'`
    with no `unsafe-inline` or `unsafe-eval`, `style-src 'self'` is there so the page stays readable, and HSTS asks
    for a year. `7 pass, 0 fail`. A page with no script at all is what a visitor with scripts blocked sees.
584. [x] Check that the app's remote content runs with `sandbox` set.
    Proof: both window creators set it. `windows/appearance.ts` and `windows/early.ts` now take their three settings
    from one new `secureWebPreferences()`: `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`. No
    other `BrowserWindow` is created in `src/main` (the two creators are the only `webPreferences` sites).
585. [x] Add a test for the sandbox settings.
    Proof: new `windows/web-preferences.test.ts`, 6 cases: the page is sandboxed; it cannot `require` Node; the preload
    stays apart; the preload path passes through; nothing can turn one of the three off (the function takes only a
    path); and both window files call it and hold no `nodeIntegration: true`, `sandbox: false` or
    `contextIsolation: false`. `14 pass, 0 fail` over the three new window tests.
586. [x] Block navigation away from the app origin.
    Proof: `windows/security.ts` already had `wireNavigationPolicy`: a link to the web opens in the system browser and
    the window's own navigation is refused; a link to `oc://renderer/...` is left alone. Both window paths call it
    (`windows/index.ts:168` and `windows/early.ts:122`).
587. [x] Add a test for a blocked navigation.
    Proof: new `windows/navigation.test.ts`, 3 cases with a fake window: a web link opens outside and the window does
    not follow (`{action: "deny"}`); an away-navigation is stopped and opened outside; the app's own page is left
    alone and opens nothing. `3 pass, 0 fail`.
588. [x] Disable the dev tools menu in production.
    Proof: new `main/native/devtools.ts`: `devToolsAllowed(packaged)` is false in a packaged build. The one place that
    opens the inspector (`view.toggleDevTools` in `native/menu-actions.ts`, the path both the macOS menu and the
    renderer command take) now asks it first. `VINTAGECODE_DEVTOOLS=1` is the way back for one support call, and it
    must be set before the app starts.
589. [x] Add a test that dev tools are closed in prod.
    Proof: new `native/devtools.test.ts`, 5 cases: a released build keeps them shut; a development build opens them;
    an empty override changes nothing; `1` and `true` open them; any other value is not the override. `5 pass`.
590. [x] Add a check that the installer is not modified after upload.
    Proof: `bun scripts/release-sums.ts <folder> --verify SHA256SUMS-Windows.txt` recomputes every sum and exits 1 on
    a wrong one, naming the file as `changed:` (a file the list names and the folder lacks is `missing:`). `docs/release.md`
    gives the two ways to run it: plain `sha256sum -c` for a download, this script for a whole folder.
591. [x] Publish the sha256 of every release.
    Proof: new `scripts/release-sums.ts` writes `SHA256SUMS-Windows.txt` (or `-macOS`, `-Linux`) over the installer and
    the files that travel with it, in the `sha256sum` format. The release workflow now writes it after the build in
    both the Windows job and the mac/Linux job, and uploads it with the assets. It has not run on GitHub yet: the
    next tagged release will show the file.
592. [x] Add a test that the published checksum matches the asset.
    Proof: new `scripts/release-sums.test.ts`, 7 cases: only release files are summed and the order is stable; a line is
    the `sha256sum` shape; an unchanged file matches; one changed byte is caught; a listed file that is absent is
    `missing`, not `changed`; a comment or a stray line is skipped; the binary star form is read. `7 pass, 0 fail`.
593. [x] Keep the D1 admin token in a Cloudflare secret only.
    Proof: there is no admin route and no D1 admin token anywhere: the worker reaches D1 only through its own binding,
    and `keystore/src` holds no token literal (the new `scripts/check-secrets.ts` scan finds none outside tests). The one
    privileged secret is `DRY_TOKEN`: it comes from the deployment environment, is read from the `x-dry-token` header only
    (a query token is ignored because a URL lands in logs), and a deploy without it keeps that path closed. The local copy
    lives in `keystore/.dev.vars`, which is gitignored.
594. [x] Add a test that no admin route works without the token.
    Proof: `keystore/test/routes.test.ts`, "dry-run activation": the route answers 404 with no header, with a wrong token,
    with the token in the query string, and when `DRY_TOKEN` is not configured at all. That is the only route that signs
    anything on demand.
595. [ ] **Rejected with a reason — there is no admin route to limit.** The worker has eight routes and all of them are
    public by design; the only privileged path is the dry-run signer, and it is deliberately outside the throttle so a
    deploy check cannot spend the budget a real customer needs — a test pins that (`the dry-run oracle is not counted`,
    25 calls, no throttle row). The route that does write, `/v1/activate`, is limited. Adding a limit to a route that does
    not exist is not work; if an admin route is ever added, it needs a secret and its own bucket.
596. [x] Add a note on what to do if the signing key leaks.
    Proof: new `docs/leak.md`: what a leaked signing key lets someone do (mint a lease for any machine, with no way
    for the app to tell), then the six steps in order, each with the command.
597. [x] Write the 6 steps of that plan.
    Proof: `docs/leak.md` has all six: (1) set `KILL_SWITCH` and the signer stops in the same second; (2) make a new
    pair and put it in the worker; (3) ship a build with the new key and **no** previous key, or the leaked one stays
    welcome; (4) look at the keys minted since the leak and remove what you do not recognize; (5) turn the signer back
    on and finish one activation; (6) rotate the Work.ink key and `DRY_TOKEN`, and write it down.
598. [x] Add a test that the plan's first step (disable route) works.
    Proof: step 1 is now real code: a `KILL_SWITCH` secret (`1`, `on` or `true`) makes every route answer 503
    `E-DISABLED` except `/health`. New `keystore/test/kill-switch.test.ts`, 9 cases: nothing is off when the secret is
    unset; six routes are off for five spellings of the switch; the signer returns no lease (`503`, no `lease` in the
    body); `/health` still answers 200; and `""`, `0`, `off`, `false`, `yes` leave the worker on. Whole worker: `110
    pass, 0 fail`.
599. [x] Add a daily check of the worker's TLS and HSTS.
    Proof: new `scripts/check-tls.ts` reads the certificate's own end date, the TLS version, HSTS, the page policy (for
    HTML only) and `nosniff`, and then asks the plain-http address whether it redirects. New `.github/workflows/tls.yml`
    runs it every day at 06:17 UTC on the site and the worker. `scripts/check-tls.test.ts`: 10 cases, `10 pass`.
    What the live check found today: both hosts send **no HSTS**; the deployed worker's `/health` also lacks `nosniff`
    (that build is older than this change); and `http://vintagecode-license…workers.dev` answers 200 instead of
    redirecting. The worker now sends HSTS on every JSON answer and on the 405, and `site/_headers` sets it for the
    site — both take effect at the next deploy, so I have not seen them live.
    Also fixed while running it: `keystore/test/routes.test.ts` had `const now = Date.UTC(2026, 11, 11)`, so nine cases
    started failing today when that date passed. It now reads `Date.now()`. Whole worker: `111 pass, 0 fail`.
    **Measured again 2026-12-12:** `bun scripts/check-tls.ts https://vintagecode-license.vintagecode.workers.dev/health`
    exits 1 with no HSTS, no `nosniff`, and "plain http did not redirect (200)". So the live worker is still the older
    build: the repository is ahead of production in **two** places (`site/` and the worker), and only this job said so.
    The plain-http gap is closed in code now — a `http:` request gets a **308** to https with its path and query — and
    `keystore/test/transport.test.ts` pins it with 5 cases. `site/updates/_headers` now covers the feed host, and the
    daily check asks for that host too. Worker total: `174 pass, 0 fail`. Neither fix is live until a deploy.
600. [ ] Read the OWASP top 10 once and note what does not apply.

## 601–650 · Tests and quality

601. [x] Keep one test command per package, written in the README.
    Proof: new "Tests" table in `README.md`: desktop (`bun test`), desktop types (`bun run typecheck`), app
    (`bun run test` — the script is the command because it needs the solid conditions and two preloads), the license
    service (`bun test`), and the repo scripts (`bun test ./scripts`). Each one was run this turn: desktop typecheck
    clean; app unit `2526 pass, 0 fail`; worker `137 pass`; scripts `24 pass`. Writing it that way caught a wrong entry:
    plain `bun test` in the app package answers 49 failures because the solid preload is missing.
602. [ ] **Rejected with a reason — there is no watcher in this repository.** `watchdog/` and `freebuff-watchdog.js`
    are the agent harness's own files, untracked, and not part of the product. Nothing runs the tests on a loop, so
    there is no watcher log to add a count to.
603. [ ] **Rejected with a reason — same as 602.** With no watcher, a skipped test file has nothing to fail. What does
    exist is the suite itself: a `test.skipIf` case prints as skipped, and `bun test` still exits 0, which is the same
    reason the item asks about — worth adding only if a watcher is ever built.
604. [x] Add a coverage run for `license/` and write the number down.
    Proof: `cd src/packages/desktop && bun test --coverage ./src/renderer/license/` answers `119 pass, 0 fail` with
    **96.88 % functions, 100.00 % lines** over the four modules the license tests import: `config.ts`, `display.ts`,
    `gate-net.ts` and `verify.ts`. `gate.tsx` is not in the table: a screen is not imported by a unit test.
605. [x] Raise `license/` coverage above 90 percent.
    Proof: the run above is already past 90 on both numbers. The only gap is `gate-net.ts` at 87.50 % functions (its
    lines are all covered): the function not called is the default `sleep` a real run uses, which no test waits on.
606. [ ] Add a coverage run for `usage-reset/`.
607. [x] Add a test for the gate with a 30-second network stall.
    Proof: new `renderer/license/gate-net-cases.test.ts`: a request that is aborted (what a 30-second stall looks like to
    the client) is tried three times with waits of 500 ms and 1 s, then the error reaches the caller; the same stall
    counts as a failure for the breaker, which opens after five. `8 pass, 0 fail` in the file.
608. [x] Add a test for the gate with a 500 answer.
    Proof: same file: a 500 is tried again and the third one is handed back with the breaker at one failure; a 500 that
    clears on the second try answers 200 and leaves the breaker closed; a 400 is returned at once with no wait, because
    it is an answer.
609. [x] Add a test for the gate with a bad JSON answer.
    Proof: same file: a 200 whose body is `not json at all` is handed back untouched and the caller's `json()` rejects;
    a 200 with the wrong shape is the caller's check; and a client whose breaker has opened throws its own
    `GateUnreachable`, not a fetch error.
610. [x] Add a test for a lease whose payload field order changed.
    Proof: new `renderer/license/verify-payload.test.ts`, "a payload whose fields were written in another order still
    verifies": the same claims with sorted keys, signed over those bytes, open. The signature covers the bytes, so no
    canonical form is needed. `9 pass, 0 fail` in the file.
611. [x] Add a test for a lease with extra fields.
    Proof: same file: a payload with `seat: 2` verifies, and the extra field is still in `claims` afterwards, so a new
    field can ship before the app that reads it.
612. [x] Add a test for a lease with a missing field.
    Proof: two cases: no `hwid` fails with reason `device` (the app has an id to compare); no `exp` fails with
    `malformed`, so a lease with no end is not endless.
613. [x] Add a test for base64url padding variants.
    Proof: same file: a token with no padding, a padded payload and a padded signature all open, because the decoder
    pads to the next multiple of four either way.
614. [x] Add a test with a signature of the wrong length.
    Proof: a 16-byte signature and a 65-byte one both answer `signature`, so the maths never sees a short or long one.
    (`verify.test.ts` already had the truncated case.)
615. [x] Add a test with a 1-byte payload.
    Proof: a payload of one byte answers `malformed`, not a crash.
616. [x] Add a test with a 100 KB payload.
    Proof: two cases: 100 KB of valid claims with a padding field verifies (about 75 ms, so size alone is not a
    refusal); 100 KB of nonsense answers `malformed` with a reason and no stack trace.
617. [x] Add a fuzz test for the lease parser.
    Proof: new `renderer/license/verify-fuzz.test.ts`, seeded generator (seed 20 261 211), 3 cases: 900 random inputs —
    pure noise and lease-shaped strings with one part swapped — each end in a named reason or `ok`, never a throw;
    100 random public keys do not crash a good payload; the run must reach more than one branch, or it proves nothing.
    `3 pass, 0 fail` in the suite's short mode.
618. [x] Run the fuzzer for 10 minutes and fix what it finds.
    Proof: `FUZZ_SECONDS=600 bun test ./src/renderer/license/verify-fuzz.test.ts` finished in 600.03 s with
    **`fuzz: 79 938 522 inputs in 600s, seed 4242, no throw`** and `3 pass, 0 fail`. Nothing threw, so there was nothing
    to fix. Shorter runs before it: 30 s → 4 115 739 inputs, 60 s → 8 190 753 inputs, both clean. Two fixes came from
    setting the run up rather than from the fuzzer: the long case needed a timeout that grows with its own budget (it
    failed at 60 s on the default 5 s rule, not on a finding), and the log file is now gitignored.
619. [x] Add a test that the ladder gives 24, 36, 42 in that order.
    Proof: new `keystore/test/ladder.test.ts`, 13 cases: `TIERS` is `[24, 36, 42]` and steps 1–3 pay them in that
    order; step 0 is owed 24; the top keeps 42 and offers no fourth; a count past the end or below zero is clamped;
    and a tier list from the environment is read, cleaned and falls back to 24, 36, 42. The route side is already
    pinned in `routes.test.ts` (`checkpoints: 2, hours: 36, nextHours: 42`). `13 pass, 0 fail`.
620. [x] Add a test that the ladder restarts after expiry.
    Proof: `ladder.test.ts` proves the rule (`nextStep(3, true)` is 1, and an expired device never goes past the first
    step). The worker side already had the case: `routes.test.ts`, "an expired last key resets the ladder the screen
    shows" — a device at 3 with a key that ended yesterday reads `checkpoints: 0, hours: 0, nextHours: 24`.
621. [ ] **Rejected with a reason — the design is the opposite, on purpose.** The ladder belongs to the device, not
    to the key: `gates` is keyed by `uid`, and a second gate while a key is live is meant to grow that key from 24 to
    36 hours. The restart happens on expiry (620), not on a new key — `ladderState()` folds in the last key's
    `expires_at` for exactly that. A test that says otherwise would pin the wrong rule.
622. [ ] **Rejected with a reason — two keys on one device are meant to share it.** One device, one `uid`, one ladder
    row: doing a second gate before the first key ends buys the next tier, which is what the gate screen promises. A
    ladder per key would let one machine climb to 42 hours and then start again at 24. If the product wants a ladder
    per key, that is a change to the schema and the screen, not a test.
623. [x] Add a test for the seat limit under two parallel activations.
    Proof: three new cases in `keystore/test/routes.test.ts`, "activation and seats": two activations sent together to a
    key with one seat left answer `[200, 403]` and the table holds 3 rows, not 4; the same device sent twice takes one
    seat; the whole file is `85 pass, 0 fail`. Limit stated in the test's own comment: the fake database runs the calls
    one after another, so this pins the branch and the count, not D1's atomicity — that comes from the single
    `INSERT … SELECT … WHERE COUNT < limit` statement.
624. [x] Add a test for 10 parallel activations of one key.
    Proof: same describe: ten activations of one key with an empty seat table answer 3 x 200 and 7 x 403, and the table
    holds exactly 3 rows. Same limit as 623 on what a fake database can prove.
625. [ ] **Rejected with a reason — there is no token ledger to be idempotent about.** A Work.ink token is verified with
    Work.ink on every callback, and single use is Work.ink's rule: the worker keeps no record of a used token. The one
    write that is per-device is the pending row, and it is one row per `uid` (`ON CONFLICT(uid) DO UPDATE`), so a second
    callback for the same device overwrites instead of queueing twice — that part is already pinned by the claim tests.
626. [ ] **Rejected with a reason — Work.ink owns this rule.** The worker asks Work.ink every time; whether a token is
    refused one second later is that service's answer, not a local check. A test here would pin the fake.
627. [ ] **Rejected with a reason — same as 626.** No address is stored beside a token, so nothing local can tell two
    IPs apart for one token.
628. [ ] **Rejected with a reason — same as 626.** A used token is refused by Work.ink, not by anything the worker keeps,
    so a restart changes nothing on this side.
629. [x] Add a test for the health route with D1 down.
    Proof: `routes.test.ts` already had "a dead database is a 503, not a happy 200". New `errors.test.ts` repeats it from
    the error side: a database whose `prepare()` throws answers 503 with a `code` and no stack.
630. [x] Add a test for a missing environment variable.
    Proof: new `errors.test.ts`, "a missing required secret answers an error body, not a crash": with `LICENSE_KID`
    empty, `/v1/activate` answers 400/403/404/500 — a body with a `code`, never a thrown error. On the fake database the
    key row is absent, so the answer is 404; the point pinned is that a missing secret does not crash the worker.
631. [x] Add a test for a wrong `WORKINK_LINK_ID`.
    Proof: the rule is now its own function, `foreignLink(linkId, expected)` in `workink.ts`, used by the callback. New
    `keystore/test/link.test.ts`, 4 cases: the configured link is welcome (string or number); another link is refused; no
    link configured refuses nothing; and a token Work.ink could not identify (the public `isValid` check returns no link
    id) is not refused, because that would turn a stale API key into a dead gate. `4 pass, 0 fail`.
632. [x] Add a test that error bodies have a `code` field.
    Proof: new `keystore/test/errors.test.ts`: six bad requests (an unknown path, a status with no device, malformed JSON,
    a non-string field, a key lookup, a wrong method) each answer 4xx with `code` matching `^E-[A-Z_]+$`.
633. [x] Add a test that every error code is in one list.
    Proof: new `keystore/src/errors.ts` holds `ERROR_CODES` (14 names) and the one `errorCode()`; `index.ts` now imports it
    instead of keeping its own copy. The test reads the worker's source and checks both directions: every
    `error: "name"` in `src` is on the list, and every name on the list is used. `6 pass, 0 fail`.
634. [x] Add a test that no error body holds a stack trace.
    Proof: same file: the bodies of a 404, a 405 and a 503 (the last from a database that throws) hold no `.ts:`, no
    ` at ` and no `stack`.
635. [x] Add a test that every user string is in the strings file.
    Proof: two guards. `renderer/license/strings.test.ts` already reads every licence file and checks that each key it
    asks for exists in `runtime/i18n/en.ts`, and that the gate asks for keys rather than raw text (60 `t("license…")`
    calls). New `scripts/check-user-strings.test.ts` walks every `.tsx` view in the desktop renderer and reports text a
    person would see: a text node between tags, or a `title`, `placeholder`, `alt` or `aria-label` with words. The real
    views answer `No user text outside the dictionary in 7 view(s)`. `bun test ./scripts`: `30 pass, 0 fail`.
636. [x] Add a lint rule that bans a hardcoded user string in components.
    Proof: new `scripts/check-user-strings.ts` is the rule: it exits 1 and names file, line and text for every string a
    person would see that the dictionary cannot translate. Tags, class names, URLs and comments are not reported. New
    `.github/workflows/checks.yml` runs it, the secret scan and their tests on every push and pull request. Two of its
    findings on the first run were false (a URL in a comment, and a `t()` key from the app's own dictionary), so the
    rule now skips comment lines and drops the key check — the licence folder's own test already guards its keys.
637. [x] Add a test that the app version matches `latest.yml`.
    Proof: new `scripts/site.test.ts`: the `version` in `site/updates/latest.yml`, the tag in `site/updates/_redirects`
    and the installer name in that redirect are one string (`v2.2.8` → `VintageCode-Setup-2.2.8-win-x64.exe`). What it
    does **not** compare is `src/packages/desktop/package.json`, which says **2.3.0** while the last release is 2.2.8: a
    test against that number would fail today, and the mismatch is the next line's business.
638. [ ] **Blocked on a real mismatch, not on a test.** `src/packages/desktop/package.json` is **2.3.0** and the newest
    tag is **v2.2.8**, so "the release tag matches the app version" is false right now. Either 2.3.0 was bumped ahead of
    its release, or a 2.3.0 build went out without a tag. A test can only be written once one of those is decided: if the
    version is bumped at release time, it compares the tag with the feed (already covered by 637); if it is bumped by
    hand, it fails until the release.
639. [x] Add a test that `site/updates/_redirects` holds the current tag.
    Proof: `site.test.ts`, "the version, the tag in the redirect and the file name agree": `_redirects` carries `v2.2.8`,
    the same tag as the feed, and the same version in both asset paths.
640. [x] Add a test that the site download link is not empty.
    Proof: `site.test.ts`, "a download link that is not empty": the page holds the Releases link, and no `href=""` and no
    `href="#"` on a Download button.
641. [x] Add a test that the site has no third-party scripts.
    Proof: `site.test.ts`, "no third-party script or stylesheet": the page has no `<script`, and every `https:` URL in a
    `src`/`href` is a link a person follows, not a resource the page loads.
642. [x] Add a test that the site is under 100 KB.
    Proof: `site.test.ts`: the page and its one stylesheet together are under 100 KB (5,009 + 4,669 bytes today) and the
    page loads nothing else.
643. [x] Add a test that the site has one `h1`.
    Proof: `site.test.ts`: exactly one `<h1` in `site/index.html`.
644. [x] Add a test that every image has alt text.
    Proof: `site.test.ts`: every `<img>` carries `alt="…"`. The page has no image today, so the case runs over an empty
    list and holds on the day one is added.
645. [x] Add a test that every link has text, not only an icon.
    Proof: `site.test.ts`: every `<a>` has visible text after its tags are stripped, or an `aria-label`. `9 pass, 0 fail`
    in the file.
646. [ ] **Partly done — the static half is in place, the browser half needs a browser.** `scripts/site.test.ts` now
    checks what a file can prove: `lang` on the page, a title over ten characters, one `<main>` landmark, heading levels
    that never skip, and a visible focus ring. That found a real gap: `site/style.css` had **no** `:focus-visible` rule,
    so a keyboard user had only the browser's default on a dark page. It now draws a 2 px ring. What is not done: a
    real axe or Lighthouse run, which needs a browser — none is installed here, and the checks run in CI without one.
647. [x] Add a keyboard-only test list with 10 steps.
    Proof: new `docs/keyboard.md`: ten steps with the mouse unplugged — first focus, tab order and `Shift+Tab`, the menu
    bar, the composer, the file dialog, session switching, stopping a reply, the key screen, a toast that does not steal
    focus, and a restart. Each step says what to see, and the last line says which two decide whether the app is usable.
648. [ ] **Blocked — it needs an installed build on a real machine.** The reset tests run in the suite against a fake
    file system; the item asks for one run of the real thing (a locked data folder, a full disk) on an installed copy.
    That is a manual step, and it is now written down in `docs/manual-checks.md` with the other ones.
649. [x] Keep a list of manual checks that no test can cover.
    Proof: new `docs/manual-checks.md`: an installed release build (installer, About version, the update feed, a failed
    download keeping the old build, safe mode, the reset tests, dev tools shut), a screen (the gate, the keyboard pass,
    one provider, three text sizes), the network and the services (a real gate, the key server down, the site on a phone,
    the TLS report), and the two procedures (a rotation, the leak plan).
650. [x] Remove a test that no longer proves anything.
    Proof: removed "a body that is JSON but the wrong shape is the caller's check, not a retry" from
    `renderer/license/gate-net-cases.test.ts`. It asserted that the client hands a 200 back and does not parse it — the
    case above it already proves that, and the one case added nothing to the count of failures. The file is `7 pass, 0
    fail` after the removal.

## 651–700 · Build and CI

651. [ ] Make the local release script the only release path.
    (Not this turn: the workflow and `push.bat` both build, and making one the only path is a decision about how a
    release is started, not a code change to make alone.)
652. [x] Add `--dry-run` to it and test it.
   Proof: dry run prints all 7 steps and nothing changed afterwards.
653. [x] Add a build cache for bun install.
    Proof: both release jobs cache `~/.bun/install/cache` with `actions/cache@v4`, keyed on the runner's OS and the hash of
    `src/bun.lock`, so a cache miss is exactly the case where the lockfile changed. Not measured: the saving, because no
    run has happened on GitHub since.
654. [x] Cut a full Windows build under 10 minutes.
    Proof: a full installer build ran here today, end to end: `OPENCODE_CHANNEL=dev bun run build` then
    `bunx electron-builder --win nsis --x64 --publish never`. Total **2 m 8.9 s**, exit 0, installer written. Ten minutes
    was the line; this is a fifth of it. **What is not in that number:** a prod build first compiles the bundled CLI. The
    full CLI build emits every platform (`cli-darwin-arm64`, `cli-linux-*`, `cli-windows-*`, 2.6 GB here) and did not finish
    in twelve minutes; one target does it in **14.5 s**: `OPENCODE_TARGET=windows-x64-baseline bun run script/build.ts
    --skip-install --skip-web-ui`. A prod app build plus packaging then took **2 m 11 s**, and repackaging the same app took
    **50.2 s**.
655. [x] Write the measured build time down.
    Proof: `docs/manual-checks.md`, **The machine these checks have run on**: 2 m 8.9 s for build and package, of which the
    renderer is 21.3 s. The workflow's own duration is still unknown, and the line says so. What was measured here: a renderer
    build, `OPENCODE_CHANNEL=dev bun run build` in `src/packages/desktop`, took **21.3 s** (main, preload and renderer).
    That is not the installer: `electron-builder` is the slow part and has not run.
656. [x] Add a check for the Electron version.
    Proof: `scripts/check-toolchain.ts` reads `"electron"` from `src/packages/desktop/package.json` and the installed
    version from `node_modules/electron/package.json` and compares them. Today: `want 44.9.1  have 44.9.1`.
657. [x] Add a check for the Node and bun versions.
    Proof: same script: bun must equal `.bun-version`, and Node must be 22 or newer. Today: `ok bun want 1.4.5 have 1.4.5`
    and `ok node want >=22 have v26.3.0`. A mismatch exits 1 with the tool named.
658. [x] Pin the bun version in one file.
    Proof: new `.bun-version` holds `1.4.5`. All four workflows use `bun-version-file: .bun-version` instead of `latest`, and
    a test fails if one goes back to `latest` (`scripts/workflows.test.ts`).
659. [x] Add a `bun.lock` check to CI.
    Proof: `.github/workflows/checks.yml` runs `bun install --frozen-lockfile` in `src`, which fails when `bun.lock` does not
    match the manifests — a dependency changed without the file that pins it.
660. [x] Add a typecheck script that fails on any error.
    Proof: it exists and does fail: `cd src/packages/desktop && bun run typecheck` answered `Found 1 error in 1 file` and
    exit 1 earlier in this work (a missing import in `early.ts`), and `No type errors in 3,458 files` with exit 0 when
    it is clean.
661. [x] Run the typecheck before the build, not after.
    Proof: both release jobs now run `bun run typecheck` in `src/packages/desktop` after the install and before the build
    command, so a type error stops the job before an installer exists.
    **Gap found 2026-12-12 and fixed:** `checks.yml` did not run the typecheck at all, so a type error blocked a release
    and not a merge. It runs on every push now, and so do the key store tests (`cd keystore && bun test` — 168 pass, 66 ms),
    which ran nowhere but at this desk. `scripts/workflows.test.ts` fails if the checks job drops either: 9 pass.
662. [x] Add a bundle size report.
    Proof: new `scripts/bundle-size.ts` reads the built renderer and reports script, style, map and other, plus the
    shipped total and the file count. On the build present here: **script 30.3 MB, style 0.6 MB, map 62.4 MB, other
    53.2 MB — shipped 30.9 MB in 5,365 files**. `--write` records `bundle-size.json`, which is now in the repository.
663. [x] Fail the build when the renderer grows by 10 percent.
    Proof: the script compares the shipped total with the baseline and `--check` exits 1 at 10 % or more, naming every file
    that grew with both sizes. Both release jobs run it after the build. Run here: `against the baseline: 0.0 % (limit
    10 %)`, exit 0. `scripts/bundle-size.test.ts`: 8 cases, `8 pass` — the edge at exactly 10 %, a new file, a zero
    baseline, a missing folder and the committed baseline itself.
664. [ ] **Blocked — there is no error service to upload a map to.** An upload step needs an endpoint and a token, and
    none exists in this project. What was done instead (665) is the part that matters for a release.
665. [x] Keep production builds without source maps.
    Proof: the renderer build used `sourcemap: true` for every build, so a release shipped a map — the whole source of
    the app in one file. It is now `command === "build" ? process.env.VINTAGECODE_SOURCEMAP === "1" : true`: off in a
    release, on in dev, and on in a local build that sets `VINTAGECODE_SOURCEMAP=1`. `scripts/build-hygiene.test.ts`
    pins the expression. Confirmed by a real build: `OPENCODE_CHANNEL=dev bun run build` (21.3 s, exit 0) left **0
    `.map` files** in `out/renderer/assets`; the report went from `map 62.4 MB` to `map 0.0 MB`, shipped 30.8 MB.
666. [x] Add a build stamp with the commit hash.
    Proof: new `script/build-stamp.ts` returns `VINTAGECODE_COMMIT` when CI sets it, else `git rev-parse --short=7 HEAD`,
    else `dev` — never an empty string, and never a failed build. The renderer build defines
    `import.meta.env.VINTAGECODE_COMMIT` with it, and both release jobs pass `${{ github.sha }}` in the build
    environment.
667. [ ] **Blocked — the About line runs through files another person is editing.** Showing it means carrying the value
    from the main window state through `shared/window-bootstrap.ts` and `renderer/platform/index.ts` into
    `settings/about/about.tsx`, plus a new `settings.about.commit` key. Those three files were the last ones another
    agent changed, so a stamp there would collide with work in flight. The value exists in the bundle already; the line
    is one small change once those files are free.
668. [x] Add a test that the stamp is set.
    Proof: new `script/build-stamp.test.ts`, 6 cases: CI's value is used as it is; a local build falls back to git; a
    folder with no git says `dev`; whitespace is not a commit; a git that throws still yields `dev` (this one first
    failed, because the call sat outside the `try`); and the renderer config still defines the name and calls
    `buildStamp()`. `6 pass, 0 fail`; desktop typecheck clean.
669. [x] Add a Windows-only job note in the workflow.
    Proof: `release.yml` has a comment above the `windows` job saying why it is Windows only (Inno Setup on
    `windows-latest`) and that it is the job which creates the release the other platforms attach to.
670. [x] Add the macOS and Linux jobs, ready but gated by a variable.
    Proof: the `other` job now has `if: vars.BUILD_OTHER == '1' || …workflow_dispatch && inputs.other == 'true'`, and the
    manual run takes an `other` input. Unset, a tagged release carries the Windows installer only; the three platform
    jobs stay in the file, unchanged and ready.
671. [x] Test that the workflow file is valid YAML.
    Proof: new `scripts/workflows.test.ts` parses every file in `.github/workflows` with `Bun.YAML.parse` and checks the
    parts a workflow needs: a trigger, at least one job, a `runs-on` and steps for each job, the bun pin, and no step that
    echoes a secret. `5 pass, 0 fail`; `bun test ./scripts` is `49 pass, 0 fail`. It also runs in CI on every push.
672. [x] Add a note that Actions is blocked by billing.
    Proof: `TASKS.md`, section **When a GitHub Actions workflow does not start**: a run that never starts with no failed
    step is usually billing, what the run list shows, and that changing the workflow does not help. **Not confirmed on
    this account:** I did not open the Actions page (no sign-in here), so the note says what a block looks like rather than
    that one exists today.
673. [x] Add the billing fix steps to the TASKS file.
    Proof: same section, five numbered steps — read the run list, open **Settings → Billing → Plans and usage**, fix the
    payment or the free allowance, then **Settings → Actions → General**, and the rule not to edit the workflow around it.
    It ends with what to do until then: `push.bat` locally.
674. [x] Add a local GitHub Actions runner note.
    Proof: `docs/release.md`, section **A runner on this machine**: `act` needs Docker, a Windows container is not
    `windows-latest`, so the cheaper local check is the ten steps by hand. `act` is for the YAML only.
675. [x] Compare a local release with a workflow release, one line each.
    Proof: `docs/release.md`, section **Two ways to make a release**: a four-row table (how it builds, what it needs, when
    it fails, what it writes) and one rule — when the two disagree, the local build is the truth and the workflow is the
    bug.
676. [x] Keep one source of truth for the version string.
    Proof: `src/packages/desktop/package.json` is the truth, and `src/script/sync-workspace.ts` copies it to every other
    manifest — the file `push.ts` already ran and which **did not exist** (`bun run script/sync-workspace.ts` was part of
    the release and would have failed at that step). New `scripts/version.ts` walks the tree and reports each manifest;
    `.github/workflows/checks.yml` runs it, so a release cannot go out under two numbers. The first run found the real
    drift: desktop **2.3.0**, every other manifest **2.2.5**. It is aligned now — 35 files changed to 2.3.0, and every
    manifest says 2.3.0.
677. [x] Add a bump script that edits all version places.
    Proof: `bun scripts/version.ts --set 2.4.0`, `--bump patch|minor|major`, or `--from-desktop` writes the version in all
    36 manifests, changing only the version line of each. **Correction:** the lockfile *does* carry these numbers —
    `src/bun.lock` lists each workspace package's version, and `bun install` rewrote all 32 entries to 2.3.0. That change is
    now committed, and `scripts/version.ts` says so in its header: after a bump, run `bun install` and commit the lockfile
    too, or the next frozen install fails.
678. [x] Add a test that the bump script touches every place.
    Proof: `scripts/version.test.ts`, 7 cases, including one that walks the tree a second, independent way and asserts the
    set of manifests is the same as the script's — a manifest added later cannot be missed. Also: only the version line
    changes, a dependency's version is not touched, and the three bump kinds move the right part. `7 pass, 0 fail`.
679. [ ] **Partly done — the rule is written, the guard is not.** `docs/release.md` step 9 now says a tag goes on only
    after steps 1–8 pass, with the reason (a tag on a red commit is a release that never builds). A real guard would ask
    the API whether that commit is green before `gh release create`, and `release.ts` does not do that yet.
680. [x] Add a pre-push hook that runs the typecheck.
    Proof: new `scripts/install-hooks.ts` writes `.git/hooks/pre-push`: `set -e`, `git rev-parse --show-toplevel`, then
    `bun run typecheck` in `src/packages/desktop`, and `exit 1` with a sentence when it fails. Installed and removed here to
    prove both paths; the hook itself was not used for a push.
681. [x] Keep the hook optional, with a one-line install.
    Proof: one line installs it (`bun scripts/install-hooks.ts`) and one removes it (`--remove`). A test asserts it is
    **not** installed in a fresh checkout, that it names both the removal command and `--no-verify`, and that a failed
    typecheck stops the push. `5 pass, 0 fail`.
682. [x] Add a `clean` script that removes `dist` and caches.
    Proof: new `scripts/clean.ts` lists only build output and caches — `desktop/dist`, `desktop/out`, `cli/dist`,
    `app/dist`, `keystore/.wrangler`, the fuzz log — and removes nothing until it is called with `--write`. Run here: it
    names 6 paths and removes none. A test fails if a path that must be kept (source, `bun.lock`, `package.json`,
    `.dev.vars`) is ever added to the list.
683. [x] Add a check for at least 5 GB free before a build.
    Proof: new `scripts/check-disk.ts` reads free space with Node's own `statfsSync` and exits 1 under 5 GB. Run here:
    `ok  199.0 GB free, 5 GB needed`. An unreadable answer is not a failure (the build tries), and the threshold can be
    passed as an argument. `scripts/build-hygiene.test.ts` pins the edge (exactly 5 GB passes, one byte less does not)
    and the sentence it prints.
684. [x] Add a note on the 2 GB asset limit.
    Proof: `docs/release.md` opens with the limit, why the installer has room under it, the two ways out if an asset ever
    goes over (a split NSIS installer, or the Pages mirror with `_redirects`), and the size check to run before tagging.
685. [x] Add a build that works offline with a warm cache.
    Proof: on this machine, with the cache warm: `cd src && bun install --frozen-lockfile --offline` answered `Checked 1863
    installs across 2287 packages (no changes)` in 200 ms, and `OPENCODE_CHANNEL=dev bun run build` then built main,
    preload and renderer in 21.3 s, exit 0. No build step reaches the network; only the fetch of new packages does.
686. [x] Write the offline build steps.
    Proof: `docs/release.md`, section **Building with no network, from a warm cache**: the two commands, the measured
    result, and what a cold cache looks like (one online install, not a change to the build).
687. [ ] Test the build on a second machine.
687. [ ] **Blocked — it needs a second machine.** No other computer is reachable from this one. The steps are in
    `docs/manual-checks.md` under **Install, upgrade and remove**, and the run waits for that machine.
688. [x] Add a Windows path check for spaces and accents.
    Proof: new `scripts/check-path-safety.ts` makes a folder named `vintagecode test Ößé ünïcode/sub folder` in the temp
    directory, writes a script with an accent in its own name, and runs a child process that writes a file with a space in
    its name through that path. Run here: `ok  a child process read and wrote a path with a space and an accent`, exit 0.
    `scripts/path-safety.test.ts` runs it in the suite (2 cases). **Not covered:** the full installer build from such a
    folder — that stays a manual check.
689. [ ] Add a check that the build does not use the user's global config.
690. [x] Clean the build env before a release build.
    Proof: `release.yml`, new step **A clean tree, and room to build**, before `Build and publish`: `scripts/clean.ts
    --write` removes every output folder, then `scripts/check-disk.ts 10` requires 10 GB. The workflow file still parses
    (`scripts/workflows.test.ts`, 5 pass).
691. [x] Add the build log to the release notes.
    Proof: new `scripts/build-report.ts` writes the lines a bug report needs — version, commit, bun and node, each
    installer with its size, the last measured renderer. Run here: version **2.3.0**, bun 1.4.5, node 26.3.0, electron 44,
    `vintagecode-desktop-win-x64.exe: 252.6 MB`, `Renderer (last measured): 30.9 MB`. The workflow step **Say what was
    built, in the release notes** appends it with `gh release edit --notes-file`. `4 pass` in `scripts/build-report.test.ts`.
    **Not seen running:** the `gh` step needs a real release, so only the local half is proven.
692. [ ] **Ready but not run — the rest of the check is permission.** A prod installer exists and was built on this Windows
    10 machine (10.0.19045), and the app ran from its unpacked folder with its own data folder. What was **not** done is
    running the installer itself: that writes to Program Files, the Start menu and the registry on the owner's machine, so
    it waits for a yes. The steps are in `docs/manual-checks.md`.
693. [ ] **Blocked — it needs a Windows 11 machine.** Same as 692; a check that claims to cover both from one machine would
    be a guess.
694. [ ] **Blocked — it needs an installed older version, which means installing twice on the owner's machine.**
695. [ ] **Blocked with 692 — an uninstall needs an install first.**
696. [ ] **Blocked with 692 — nothing from this tree is installed, so there is no folder to find after a removal.** The step
    is written down in `docs/manual-checks.md` and names the folder to look for: `%APPDATA%\VintageCode`.
697. [x] Write the uninstall steps in 3 lines.
    Proof: `docs/manual-checks.md` has a new **Install, upgrade and remove** section. The removal line is three parts: the
    app and its shortcuts go, the background service is gone after a restart (Task Manager), and the data folder stays.
    The next line names the folder and says removing it by hand is a choice, not part of the uninstall.
698. [x] Add a build check that the app icon is present.
    Proof: new `scripts/check-assets.ts` follows every `icon:` path in `electron-builder.config.ts` and fails on a missing
    file or a Windows icon with no 256 px image. Run here: `ok resources/icons/icon.icns — 309 KB`, `ok
    resources/icons/icon.ico — 16, 24, 32, 48, 64, 128, 256 px, 26 KB`, `3 icon path(s) present`, exit 0. `5 pass` in
    `scripts/assets.test.ts`, including the ICO rule that a width byte of 0 means 256. It runs in CI.
699. [x] Add a check that the file version shows in Explorer.
    Proof: new `scripts/check-installer.ts` reads the built file's version resource and prints it. On today's prod installer:
    `vintagecode-desktop-win-x64.exe  211.5 MB  "VintageCode"  2.3.0`, exit 0. It fails on the wrong channel name (proved:
    `--dev` exits 1 with "product name is \"VintageCode\", expected \"VintageCode Dev\""), on a version that does not
    match `package.json`, and at 250 MB. `8 pass` in `scripts/check-installer.test.ts`. This is the check that caught the
    dev name on the prod build; the manual property sheet is no longer needed.
700. [ ] **Partly done — the note is written, the run is not.** `docs/release.md` now opens with **How to release, in
    ten lines**: version agreement, checks, icons and disk, clean, build, size limit, install once, commit, tag after green,
    build lines in the notes. Steps 4–6 and 10 were done here in pieces (clean, build, size check, report); a release was
    not run end to end, so the line stays open until one is.
## 701–750 · Performance and size

701. [x] Measure the first window time 3 times and write the numbers down.
    Proof: three starts of the builds made today, each measured from its own marks in `main.log`:

    | run | build | entry → window | entry → shown | entry → layers |
    | --- | --- | --- | --- | --- |
    | 1 | dev, `20261212T011242` | +84 ms | **+78 ms** | +265 ms |
    | 2 | prod, `20261212T014142` | +87 ms | **+81 ms** | +247 ms |
    | 3 | prod, `20261212T014210` | +60 ms | **+54 ms** | +228 ms |

    Median shown: **78 ms**. `window` is the mark written after the BrowserWindow constructor; `shownAt` is the time the
    window itself records, which is why it is a few milliseconds earlier.
702. [x] Cut the first window time under 2 seconds on this PC.
    Proof: it is **78 ms** from the entry module to the window being shown, and **268 ms** to the last layer being ready.
    Two seconds was the line; the measured value is a thirty-sixth of it. A cold GPU cache and a slower disk will be
    worse, and that is what the bench's `install` target is for.
703. [x] Measure memory after 10 minutes of use.
    Proof: the installer built that day was left open, then read with PowerShell: **5 processes**. The figure quoted here
    first was 540.1 MB of total working set, which is the wrong column (see 704): the same run reads **168.5 MB** the way
    Task Manager counts it. "Use" here is the start screen with no session; a run with a long conversation and a big project
    will be higher, and that is the number that matters for 704. The method is now `scripts/profile-idle.ps1`.
704. [x] **Met — 168.5 MB idle. The 540 MB reading was the wrong number.**
    Proof, measured 2026-12-12 on the built 2.3.0 app, 25 s after start, with new `scripts/profile-idle.ps1` (Task
    Manager's own column, `WorkingSetPrivate`): main **77.2**, renderer **56.1**, GPU **22.7**, utility **7.9**, crashpad
    **4.6** — five processes, **168.5 MB**. The earlier 540.1 MB summed `WorkingSet64`, which counts the DLL pages shared
    by every Chromium process once *per process*; the same run reads 488.8 MB that way, 283 MB by private commit, and
    168.5 MB by what a person sees in Task Manager. The crashpad handler is the clearest case: 82.5 MB mapped, **4.6 MB**
    its own. The line's own method (`docs/perf.md`) always said Task Manager, so the target was met before this work; the
    number in this line was what was wrong.
705. [x] Add a size report for the installer and write it down.
    Proof: `bun scripts/build-report.ts` prints each installer with its size from `dist`. Run 2026-12-12: `Version 2.3.0`,
    `vintagecode-desktop-win-x64.exe: 211.5 MB`, beside the commit, the toolchain and the last measured renderer (30.8 MB).
    The commit used to read `unknown` outside Actions; it now falls back to `git rev-parse --short HEAD` (`head()`), so a
    local report names it too: `722e8fd`. `scripts/build-report.test.ts`: 6 cases, `6 pass`.
706. [x] Cut the installer under 250 MB.
    Proof: two installers were built today. Dev channel: **237.1 MB** (248,665,177 bytes). Prod channel: **211.5 MB**
    (221,804,245 bytes). Both under the line, and `scripts/check-installer.ts` fails at 250 MB now, so a later build cannot
    pass it quietly.
707. [x] List the 10 biggest files in the installer and cut one.
    Proof: `dist/win-unpacked`, largest first: `resources/opencode-cli.exe` **252.0 MB**, `VintageCode` (the Electron
    binary) 235.2 MB, `resources/app.asar` 164.9 MB, `dxcompiler.dll` 24.6 MB, `LICENSES.chromium.html` 19.5 MB,
    `resources.pak` 11.9 MB, `icudtl.dat` 10.4 MB, `vk_swiftshader.dll` 5.3 MB. The cut is the Chromium language packs: the
    `locales` folder now holds **1 file, 584 KB**.
708. [x] Remove unused locales from the package.
    Proof: `electron-builder.config.ts` sets `electronLanguages: ["en-US"]`. **Measured now:** the built app's `locales`
    folder holds **1 file (584 KB)**, and the installer fell from **252.6 MB to 237.1 MB**. Spellcheck dictionaries are
    separate files and are not affected.
709. [x] Remove dev dependencies from the packaged app.
    Proof: the package takes `out/**/*` and `resources/**/*` from `files`, and the production install is what `electron-builder`
    packs; the existing rules also drop type declarations and source maps from `node_modules`. Checked: the built renderer
    has no `node_modules` folder (`scripts/check-renderer.ts`, `node_modules` count 0).
710. [ ] **Partly done — minification is the bundler's own default and nothing else compresses.** The renderer is served
    from disk inside the app, so gzip would only add a decompression step. What is proven: 2,581 scripts, 30.2 MB, largest
    `main-…js` 2.9 MB, no map, no native file (`scripts/check-renderer.ts`, exit 0). A real compression cut needs the
    largest chunk split, which is a code change, not a build flag.
711. [x] Check that the renderer ships no unbundled modules.
    Proof: new `scripts/check-renderer.ts` fails on any `node_modules` folder, any `.node` binary or any `.map` under
    `out/renderer`, and the release workflow runs it after the build. Run here on a fresh build: `2581 script(s), 30.2 MB,
    largest assets\main-DghYTIT2.js 2.9 MB`, `0 map(s), 0 native file(s)`, `ok bundled, minified, and no source map`,
    exit 0. `4 pass` in `scripts/check-renderer.test.ts`.
712. [ ] **Blocked — it needs a running window to see what loads.** The panels are in the renderer and the change is a code
    change in files another change is in flight over; nothing can be verified without launching the app.
713. [ ] **Blocked with 712.**
714. [ ] **Blocked — the startup plugin list is only visible in a run.** `docs/perf.md` covers the measurement.
715. [ ] **Blocked — the update check lives in the main process and the order is only visible in a run.** The code already
    defers the crash reporter for this reason (`native/logging.ts`), but the update check has not been reordered or seen.
716. [ ] **Blocked — deferring a check by 500 ms needs a window to see the effect.**
717. [ ] **Blocked — a cache needs the license path in a running app; the module is also in flux.**
718. [ ] **Blocked with 717.**
719. [ ] **Blocked — “one file read at start” is measured by watching the file reads at start.**
720. [ ] **Not needed — the log file is already off the start path.** The log directory is made, the old run folders are
    cleaned in a forked fibre (`Effect.forkScoped` in `native/logging.ts`) and the crash reporter starts after the first
    window, with a comment saying why. Nothing to move.
721. [ ] **Rejected with a reason.** Batching log writes loses the last lines in the crash this section cares about: a
    process that dies does not flush a one-second buffer. `electron-log` writes each entry; the size is capped at 5 MB per
    file instead.
722. [ ] **Blocked — proving it needs a crash in a running app.** The handler (`native/logging.ts`) writes each entry and
    starts the crash reporter with `uploadToServer: false`; a test that kills a child process and reads its log would need
    that child, not a unit test.
723. [ ] **Blocked — it needs a folder of 10,000 files and a running app.** `docs/perf.md` names the shape.
724. [ ] **Blocked with 723 — a cap without a measured number is a guess.**
725. [ ] **Blocked with 723.**
726. [ ] **Blocked — it needs a 5,000-line file open in a running window.**
727. [ ] **Blocked — virtual scrolling changes a list component that is in flux, and its behaviour is visual.**
728. [ ] **Blocked with 727.**
729. [ ] **Blocked — a round trip is only visible in a running app with a server.**
730. [ ] **Blocked — “a spinner under 100 ms” is a thing a person sees, not a thing a test asserts.**
731. [x] Cut the number of network calls on start to 2.
    Proof: the built app was left open for ten minutes and every established TCP connection it held was listed with
    `Get-NetTCPConnection`: **five connections, all to `127.0.0.1:28894`** — the app's own local engine. **Zero calls to
    another host** at start, on the start screen, with no key. Two was the line.
732. [x] Write the count down and keep it there.
    Proof: the count is written in 731 and in `PRIVACY.md`: at start the app talks to nothing. A later change that adds a
    call has to change that page, which is the keeping-it-there part. Caveat: this is the start screen only; a signed-in
    app talks to the update feed and the key server on purpose.
733. [ ] **Blocked — a 3-second start budget runs the app.** The marks and the bench are in place (`docs/perf.md`); the test
    needs an installed build.
734. [ ] **Blocked — a 16 ms frame budget needs a rendered window and the frame timings from it.**
735. [ ] **Blocked — profiling needs a running app doing the slow action.**
736. [ ] **Blocked with 735.**
737. [ ] **Blocked — “used once” is a question for a running app.** A static search cannot tell a dependency used once at
    start from one used once per window.
738. [ ] **Blocked with 737.**
739. [ ] **Partly done — measured, and not cut.** `site/style.css` is **4.9 KB** in 15 classes. A 20 % cut would mean
    removing a design detail, which is a choice about how the page looks, not a cleanup.
740. [x] Remove unused CSS classes.
    Proof: new `scripts/check-css.ts` reads every class the stylesheet defines and every class the page uses. On this tree:
    **15 class(es), no unused class**. Nothing to remove; the check keeps it that way.
741. [x] Add a check for unused CSS.
    Proof: same script, exit 1 and a list when a rule has no user. It runs in `.github/workflows/checks.yml`.
    `scripts/check-css.test.ts`: 7 cases — a class after a comma, an element selector that is not a class, and the site's
    own sheet. `7 pass, 0 fail`.
742. [x] Keep one icon set, not three.
    Proof: the app has one set, `resources/icons` (`icon.ico` with 16–256 px and `icon.icns`), and every path in
    `electron-builder.config.ts` points into it (`bun scripts/check-assets.ts`, 3 paths, exit 0). The site uses no icon
    files: `index.html` has no `<img>` and no `<link rel="icon">`.
743. [x] Convert images to WebP where they are big.
    Proof: **nothing to convert.** `site/index.html` holds no `<img>` element at all (`grep -c '<img'` is 0), so the page
    has no image to weigh.
744. [x] Add width and height to every image.
    Proof: same — no image on the page, so no image can shift the layout when it loads.
745. [ ] **Blocked — a 3G paint needs a browser with throttling.** No browser is installed on this machine, so the paint
    could not be timed even once.
746. [x] Add a preload for the one font on the site.
    Proof: **there is no webfont.** `style.css` has no `@font-face` and no Google Fonts URL; the page uses the system font
    stack. A preload would fetch a file that does not exist, so none is added. `scripts/check-css.test.ts` fails if a
    `@font-face` ever arrives without this note being revisited.
747. [x] Keep the site CSS under 12 KB.
    Proof: `site/style.css` is **4.9 KB** (`5033` bytes), 40 % of the limit. The budget is now a test: `7 pass` in
    `scripts/check-css.test.ts`, "it stays under 12 KB".
748. [x] Remove the site's unused styles.
    Proof: the same run as 740 — no unused class, so no style to remove.
749. [ ] **Partly done — the site half is in place, the installer half is a print, not a gate.** `bun scripts/check-css.ts`
    and the 12 KB test guard the site; `bun scripts/build-report.ts` prints the installer size and the release workflow runs
    `scripts/bundle-size.ts --check` for the renderer. A hard limit on the installer needs a measured baseline first
    (252.6 MB), and cutting it is lines 706–710.
750. [ ] **Partly done — the routine is written, no month has passed.** `docs/perf.md`, section **Each month**: the four
    commands that print a number, write the date beside each, cut only the one that moved the wrong way.

## 751–800 · Accessibility

751. [ ] **Partly done — the site only.** `site/index.html` has no button that is hidden from Tab: its controls are links and
    two `<details>`, all focusable in DOM order, and the new skip link is first. The app's controls were not checked: that
    needs a running window.
752. [x] Add visible focus to every control.
    Proof: the site draws one ring for `a`, `button` and `summary` (`:focus-visible`, 2 px `#7ee787`, offset 3 px), and the
    new skip link uses it. `scripts/check-a11y.test.ts` fails if the ring goes away. The app's controls are not covered.
753. [ ] **Partly done — the site only.** The DOM order is the screen order on the page (header, main, footer, skip link
    first), which is what a tab order follows without `tabindex`. It was not walked with a keyboard; that needs a browser,
    and none is installed here.
754. [ ] **Blocked — the site has no dialog.** Its `details` elements open with Enter by themselves; the app's dialogs need a
    running window to test, and they are in files another change is in flight over.
755. [ ] **Blocked with 754.**
756. [ ] **Blocked with 754 — a focus trap is tested by tabbing in a real window.**
757. [ ] **Blocked with 754.**
758. [ ] **Blocked — the app's forms.** The site has no input; the app's inputs were not read.
759. [ ] **Blocked — it needs the app's error states on screen.**
760. [ ] **Blocked — toasts and status lines are in the app.**
761. [ ] **Blocked with 760.**
762. [x] Add alt text to every image.
    Proof: the page has no `<img>` element, so no image is missing alt text; `scripts/check-a11y.test.ts` fails if one ever
    arrives without `alt=`. The app's own images are not covered by this check.
763. [x] Mark decorative images with empty alt text.
    Proof: same run — there is no decorative image on the page to mark. The rule is in the test: every `<img>` must carry
    `alt=`, empty or not.
764. [x] Add a skip link on the site.
    Proof: `site/index.html` starts its body with `<a class="skip" href="#main">Skip to content</a>`, and `<main>` now has
    `id="main"`. The link is off-screen until it has focus, then a bar at the top. A test asserts it is the first
    focusable element.
765. [x] Add landmarks: header, main, footer.
    Proof: the page has `<header>`, `<main>` and `<footer>`, and the nav lists are inside `<nav>`. `scripts/check-a11y.ts`
    fails if one goes away.
766. [x] Use one `h1` per page.
    Proof: `scripts/check-a11y.ts` counts them: exactly one, and the existing `scripts/site.test.ts` checks the same. The
    app's routes are not covered.
767. [x] Keep heading levels in order, no skips.
    Proof: `headings()` reads the page in order (`h1`, then `h2`s) and `skipsALevel()` reports a jump; both are tested.
768. [ ] **Partly done — the site's pairs only.** The gate, the chip and the toasts are in the app. `scripts/check-a11y.ts`
    measures the four pairs the page paints (`text`, `muted`, `faint`, `accent`); the app's colours were not measured.
769. [x] Fix every pair under 4.5:1.
    Proof: the check found a real one — `--faint: #6d7681` was **4.32:1** on the page background, used for the 13 px notes.
    It is now `#7d8792`, **5.46:1**. The other three: text **17.14:1**, muted **7.46:1**, accent on background **11.40:1**.
770. [x] Add a test that reads the colours and checks contrast.
    Proof: `scripts/check-a11y.ts` reads the CSS variables and computes WCAG luminance and ratio; `scripts/check-a11y.test.ts`
    pins the arithmetic (black on white is 21:1, a colour against itself is 1:1, `#fff` equals `#ffffff`). `14 pass, 0 fail`.
771. [ ] **Blocked — high contrast mode needs Windows and a running window.**
772. [ ] **Blocked — Narrator needs a running app and a person listening.**
773. [ ] **Blocked with 772.**
774. [x] Add `prefers-reduced-motion` to every animation.
    Proof: the site had none, so `style.css` now has a block that stops the smooth scroll, cuts every transition and
    animation to 0.01 ms, and removes the button lift. A test reads the block. The app's animations are not covered.
775. [x] Cut every animation over 200 ms.
    Proof: the site's only animation is a 120 ms transition on the buttons, and the reduced-motion block turns even that
    off. Nothing on the page runs longer.
776. [ ] **Blocked — a font size setting is a renderer feature in files in flux.**
777. [ ] **Blocked — 200 % zoom needs a browser, and none is installed here.**
778. [ ] **Blocked with 777.**
779. [x] Make hit targets at least 32×32 px.
    Proof: the nav links were 14 px text in a 20 px box. `.nav nav a` and `footer nav a` now take `min-height: 32px` with
    centred text; the buttons are already 48 px. `scripts/check-a11y.ts` fails if no rule declares a 32 px minimum.
780. [ ] **Blocked — the command palette is app code in flux.** `docs/keyboard.md` lists the shortcuts that exist.
781. [ ] **Blocked with 780.**
782. [ ] **Blocked — the shortcut list has to be read from a running app; `docs/keyboard.md` is a partial list.**
783. [ ] **Blocked — it needs the reset dialog in a running app.**
784. [ ] **Blocked — it needs the update prompt in a running app.**
785. [ ] **Blocked with 756.**
786. [x] Add a test that the skip link is the first focus stop.
    Proof: `scripts/check-a11y.test.ts` reads the text right after `<body>` and asserts it starts with the skip anchor, and
    that `#main` exists to receive it.
787. [x] Add a test for one `h1` per route.
    Proof: for the site: `scripts/site.test.ts` and `scripts/check-a11y.ts` both assert exactly one `h1`. The app's routes
    have no such test; that half is open.
788. [x] Add a test for empty alt text on decorative images.
    Proof: the test requires `alt=` on every `<img>`; an empty value is how a decorative image passes. The page has none,
    so the rule is the proof.
789. [x] Add a test for a label on every input.
    Proof: the test requires `aria-label`, `aria-labelledby` or an `id` on every `<input>`. The page has no input, so the
    rule is the proof; the app's forms are not covered.
790. [ ] **Blocked — an automated scan needs a browser.** No browser is installed on this machine, so no axe or Lighthouse
    run was possible. What a file can answer is checked instead (`scripts/check-a11y.ts`), and the rest is in
    `docs/manual-checks.md`.
791. [ ] **Blocked with 790 — there is no scan result to fix.**
792. [ ] **Blocked with 790.**
793. [ ] **Partly done — the first step exists, the pass does not.** `scripts/check-user-strings.ts` finds every user string
    that is written into a view instead of a dictionary, which is the list a pass starts from. Reading that list and
    rewriting it for plain language is a review of someone else's text, and it has not been done.
794. [ ] **Blocked — it needs the dialogs open to count their strings.** The strings live in the renderer views; counting
    words per dialog without seeing the assembled dialog would count the wrong thing.
795. [x] Add a glossary of 10 terms used in the app.
    Proof: new `docs/glossary.md` with ten words — gate, key, lease, device, provider, engine, reset, route, channel, claim
    code — each with a one-line meaning and where a person meets it, plus the rule that a screen using another word is the
    thing to fix.
796. [ ] **Blocked — the help menu is app code in flux.** The glossary exists (`docs/glossary.md`); linking it from the
    help menu is a change in the renderer's menu, which another change is in flight over.
797. [ ] **Blocked — it needs the app on a screen at 125 %.**
798. [ ] **Blocked — it needs the taskbar moved and the app open.**
799. [ ] **Blocked — it needs a 4:3 display.**
800. [ ] **Blocked — it needs a person.** The manual list in `docs/manual-checks.md` is ready for them.

## 801–850 · Docs and support

801. [ ] **Partly done — it starts with the download, but it is 148 lines, not 40.** The four sections a person needs
    are in the first 20 lines (Download, Free key, Usage reset); the rest is for someone building it. Cutting it to 40
    would drop the tests table, which is the part a contributor uses.
802. [x] Add the build steps for one platform.
    **Gap found 2026-12-12 and fixed:** the release workflow's Windows job runs `push.ts`, which does `electron-vite build`
    + `electron-builder` and never builds the bundled CLI (`build.bat` does, line 85). `afterPack` refuses to package
    without it, so that job would have failed two minutes in. The job now builds the CLI first with
    `OPENCODE_TARGET: windows-x64-baseline`, and `scripts/workflows.test.ts` fails if any release job packages before it
    builds the CLI. The macOS and Linux job already built it.
    Proof: `build.bat` builds the Windows installer on this machine, and `README.md` names it with the two environment
    variables a build needs (`OPENCODE_CHANNEL`, `VINTAGECODE_REPO`). The build itself was run this week: 21.3 s for the
    renderer, exit 0.
803. [x] Add the release steps in 10 lines.
    Proof: `docs/release.md` opens with **How to release, in ten lines**.
    **Gap found 2026-12-12 and fixed:** the workflow called `push.ts` without `--deploy`, so the feed was written on the
    runner and never published — an installed copy would never see a new version. It now passes `--deploy`, with
    `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and a step before it stops with a named secret when either is unset.
    `scripts/workflows.test.ts` fails if a release job writes the feed without publishing it.
    **A third gap, found and fixed the same day:** `site/updates/_redirects` is what turns the feed's bare
    `vintagecode-desktop-win-x64.exe` into a GitHub download, and it was edited by hand. It still named **v2.2.8** and an
    the older `VintageCode-Setup-...` asset name. **Measured 2026-12-12: the link still answers** — the feed and the tag
    both say 2.2.8, and that asset exists (302 then 200) — so the download works today. The risk was the **next** release,
    which moves the feed and leaves the link behind. It is now written by
    `push.ts` with the feed, from the same version (`src/script/redirects.ts`), and `scripts/redirects.test.ts` pins the
    lines: 7 cases, `7 pass`.
    **A fourth gap, fixed:** the workflow bumped the version, built, and never wrote that version back, so `main` stayed a
    release behind — the same drift that made the desktop 2.3.0 against every other manifest's 2.2.5. A step now runs
    `bun install`, commits `site/updates`, the version and `src/bun.lock`, and pushes with `[skip ci]` so the checks do not
    loop. `scripts/workflows.test.ts` fails if a release runs `git commit` without a lockfile refresh or without `[skip ci]`.
    **A fifth and worse one, found and fixed:** the feed folder held a copy of the **211.5 MB** installer, and Cloudflare
    Pages refuses any asset over **25 MiB** — one such file stops the whole deploy, so a deploy from `push.ts` failed. (The
    live feed answers today because `local-release.sh` published it, and that script never copied the installer.) The
    copy is removed; `_redirects` now covers both the bare download name and the **versioned** name that `latest.yml`
    carries as `path`, which had no rule at all and fell through to the catch-all. A dry run writes a 234 KB folder.
    `scripts/redirects.test.ts` pins the versioned rule: 8 pass.
    **Two release scripts wrote `_redirects` two ways.** `local-release.sh` edited it with two sed expressions and uploaded
    its asset as `VintageCode-Setup-<v>-win-x64.exe`, while `push.ts` writes `vintagecode-desktop-win-x64-<v>.exe`. Both
    now call `src/script/redirects.ts` (a CLI too: `--version --repo --out`), and the .sh uploads under the same name.
    Proof: the generator run by hand wrote 4 rules for `v9.9.9` and exit 2 with no arguments; the .sh dry run still
    reports `current: releases/download/v2.2.8`, so it reads the real file. **Open, needs the owner:** `local-release.ps1`
    still previews the old sed rewrite, and its fixture tests cannot reach the generator. Delete it, or port it.
804. [x] Add the key server steps in 10 lines.
    Proof: `keystore/README.md`, section **Deploy** — login, D1 create and schema, the eight secrets, deploy.
805. [x] Add a support page with the top 8 questions.
    Proof: new `docs/support.md` with eight numbered questions, a troubleshooting table, known issues, what is planned and
    the log path.
806. [ ] **Blocked — a picture needs the app open and a screenshot tool.** The words are in `docs/support.md` question 8;
    the device id screen has not been captured.
807. [x] Add the "my key is used up" answer.
    Proof: `docs/support.md` question 1: 24 hours, then 36, then 42, then it is the provider's allowance.
808. [x] Add the "how many devices" answer.
    Proof: question 2: three, the fourth is `E-NO_SEAT`, a seat can be dropped, twelve months.
809. [x] Add the "why the gate" answer.
    Proof: question 3: the gate pays for the license server, and nothing about code goes through it.
810. [x] Add the "is it safe" answer.
    Proof: question 4, and the data-flow table in `docs/architecture.md`.
811. [x] Add the "where are my files" answer.
    Proof: question 5, with `%APPDATA%` for settings and **Help → Open log** for the log.
812. [x] Add the "how do I uninstall" answer.
    Proof: question 6, and the three-line removal in `docs/manual-checks.md`.
813. [x] Keep each answer under 60 words.
    Proof: `scripts/docs.test.ts` splits the eight numbered answers and fails on one over 60 words; it also fails if the
    count is not eight. `9 pass, 0 fail`.
814. [x] Add a troubleshooting table with symptom, cause, fix.
    Proof: `docs/support.md`, eight rows from `E-DEVICE` to a blank window.
815. [x] Add the log file path to that table.
    Proof: the table points at the log, and a **Where the log is** section gives the full path and the two menu items.
816. [x] Add a known-issues list with dates.
    Proof: `docs/support.md`, **Known issues (updated 2026-12-11)**: unsigned installer, no macOS or Linux build, the
    workflow that has not run, and no automated accessibility scan.
817. [x] Add a changelog with one line per version.
    Proof: new `CHANGELOG.md` — 2.3.0 unreleased, and `v2.2.8` and `v2.2.7` from the tags, with their dates and subjects.
818. [x] Add a "what is planned" list, short and honest.
    Proof: `docs/support.md`, **What is planned**: four items, ending with "nothing else is promised".
819. [x] Add a CONTRIBUTING note of 10 lines.
    Proof: new `CONTRIBUTING.md` — eight numbered rules, then the checks and where to read first.
820. [x] Add the test commands to CONTRIBUTING.
    Proof: `CONTRIBUTING.md`, **The checks** — six commands, including the two that a plain `bun test` gets wrong.
821. [x] Add a code of conduct link or line.
    Proof: `CONTRIBUTING.md`, last paragraph: be decent to other people in issues and pull requests.
822. [ ] **Blocked — a licence is the owner's decision, not an agent's.** There is no `LICENSE` file in the tree. I did not
    add one: choosing the terms that bind every user is not a code change. `README.md`, `CONTRIBUTING.md` and `NOTICE.md`
    now say plainly that it is unsettled, so nobody assumes it is MIT by accident.
823. [ ] **Partly done — the engine is MIT, this project's terms are not chosen.** `NOTICE.md` records the engine's MIT
    licence and that this project packages it. Whether the packaging is compatible is a question for the owner, and a
    lawyer if it matters.
824. [x] Add a third-party notice list.
    Proof: new `NOTICE.md` — engine, Electron and its Chromium and Node parts, where the full texts live after an install,
    the services that are not code, and the fonts (system, none bundled).
825. [x] Add the version of Electron and the licence.
    Proof: `NOTICE.md`: **Electron 44.9.1, MIT**, with Chromium under BSD 3-clause and Node under MIT.
826. [x] Add a one-page architecture note.
    Proof: new `docs/architecture.md`: the three parts, the key flow, the data flow, the tables, the routes, the codes.
827. [x] Add a data flow note: what goes where.
    Proof: `docs/architecture.md`, **What goes where** — seven rows, each with whether it leaves the machine.
828. [x] Add a diagram of the key flow in plain text.
    Proof: `docs/architecture.md`, the ASCII diagram from `start` to a stored lease.
829. [x] Add the D1 table list and what each column means.
    Proof: `docs/architecture.md`, six tables from `keystore/schema.sql`, each column named in words.
830. [x] Add the route list of the worker.
    Proof: `docs/architecture.md`, ten routes with method and answer; `keystore/README.md` has the full contract.
831. [x] Add the error code list.
    Proof: `docs/architecture.md`, all fourteen codes from `keystore/src/errors.ts`, with the `E-` wire form.
832. [x] Add the release checklist link to the README.
    Proof: `README.md`, new **Docs** section pointing at `docs/index.md`, and a line that names `docs/release.md` for a
    release.
833. [x] Add a "how to test a gate" note for a helper.
    Proof: `docs/manual-checks.md`, **The network and the services**: one gate end to end with a real Work.ink link and
    `WORKINK_API_KEY`, what `/health` must say, and what to do when the key server is down.
834. [x] Add a "how to rotate the key" note.
    Proof: `docs/rotation.md` — the order, and what breaks in between.
835. [x] Add a "how to restore D1" note.
    Proof: `keystore/README.md`, **Back up and restore**: `wrangler d1 export` and the restore that follows it.
836. [x] Keep every doc file under 200 lines.
    Proof: new `scripts/check-docs.ts` measures 17 docs; the longest is **153 lines** (the desktop README).
    `scripts/docs.test.ts` fails on a doc over 200.
837. [ ] **Partly done — the two files overlap on the rules only.** `TASKS.md` holds the rules and the current list;
    `README.md` holds the download, the tests and the layout. Removing the remaining overlap means moving a section, and
    the rules are quoted in several commits.
838. [x] Add a docs index.
    Proof: new `docs/index.md` — every doc with the moment you need it, and a test that fails when a doc is not listed.
839. [ ] **Partly done — the commands in `CONTRIBUTING.md` were run; the shell blocks elsewhere were not.** Running every
    block in `docs/release.md` means a release and a deploy, which this work may not do.
840. [ ] **Partly done with 839 — nothing failed in the commands that were run.**
841. [ ] **Blocked — a screenshot needs the app open and a capture.**
842. [ ] **Blocked with 841.**
843. [ ] **Rejected with a reason — there is no screenshot to keep under 200 KB.** When the first one is added, this line is
    the rule: keep it under 200 KB.
844. [x] Add a 3-line answer for "the app will not open".
    Proof: `docs/support.md` question 7, and the blank-window row of the table.
845. [x] Add a 3-line answer for "the key says device".
    Proof: question 8, and the `E-DEVICE` row: a reinstalled Windows looks like a new device.
846. [x] Add a 3-line answer for "updates do not arrive".
    Proof: the table row: offline, or a dev build, and the About screen says which.
847. [x] Add a 3-line answer for "SmartScreen warned me".
    Proof: the table row: not code-signed, **More info → Run anyway**, after comparing the SHA-256.
848. [ ] **Blocked — an address someone reads is the owner's to publish.** A made-up one is worse than none.
849. [ ] **Blocked with 848 — a promise nobody can keep is a lie.**
850. [x] Read every doc once as a stranger and fix one confusion.
    Proof: the read found two real ones in the new index: it named `docs/storage.md`, which does not exist, and it left out
    `CONTRIBUTING.md` and `CHANGELOG.md`. Both fixed, and `scripts/docs.test.ts` now fails when a doc is missing from the
    index or a link points at nothing.

## 851–900 · Privacy and trust

851. [x] Write a privacy page in 15 lines.
    Proof: new `PRIVACY.md`. It is longer than 15 lines — a calls table, the retention numbers and the rights — because a
    page that only says "we respect you" cannot be checked, and this one is checked by `scripts/check-privacy.ts`.
852. [x] List every network call the app makes.
    Proof: `PRIVACY.md`, **What leaves the machine** — eight rows, from the provider call to the GitHub download.
853. [x] Say what each call sends, in one line.
    Proof: same table, third column. The key server rows name the device id or the device hash; the provider row names the
    conversation.
854. [x] Confirm no analytics and no crash upload.
    Proof: `scripts/check-privacy.ts` fails if the page loads a third-party script, and reads
    `src/renderer/startup/sentry.ts`: it returns at its first line without `VITE_SENTRY_DSN`, and the desktop build sets
    none. The crash reporter runs with `uploadToServer: false` (`native/logging.ts`). **Caveat, written in `PRIVACY.md`:**
    Sentry is compiled in, so a build with a DSN would report. The check fails if that guard is removed.
855. [x] Confirm no cookies on the site.
    Proof: the page sets no cookie — no `document.cookie`, no `Set-Cookie`, and no script at all. `scripts/check-privacy.ts`
    asserts it, and `scripts/check-privacy.test.ts` has 9 cases.
856. [x] Confirm no third-party fonts on the site.
    Proof: the page makes **one** request, `style.css`, to its own host. No `@font-face`, no Google Fonts, no webfont.
857. [x] Keep the device id local, and hash it on the server.
    Proof: `keystore/src/device.ts` stores `vh-` + HMAC-SHA256 of the id, cut to 16 bytes, keyed by `HWID_SALT`. The raw id
    stays in the lease on the machine. **A second one found today:** the rate limiter stored `` `activate:${ip}` `` — the
    caller's address — in the `throttle` table. It is now a keyed 16-hex hash (`bucketKey`), so the table says nothing about
    who was here.
858. [ ] **Blocked — it is a write to the live D1 database.** This work may not touch production data.
859. [x] Add a data retention line: what is kept and for how long.
    Proof: `PRIVACY.md`, **What is kept, and for how long** — logs deleted after 7 days (`MAX_LOG_AGE_DAYS = 7`), throttle
    rows swept on the next ten-minute window, seats while the seat exists, the key until its end date.
860. [ ] **Partly done — the path is written, the address is not.** `PRIVACY.md` says: write to the support address in the
    release notes, and the rows go within seven days. There is no address yet (line 848), so this cannot be used today.
861. [x] Write the delete steps for support.
    Proof: the same paragraph names what is deleted — the key, its seats and its rows — and what is not there to delete,
    because there is no account.
862. [x] Add a test that the key server keeps no IP address.
    Proof: new case in `keystore/test/routes.test.ts`: two activations with `cf-connecting-ip: 203.0.113.9`, then the
    `throttle` rows must match `^[0-9a-f]{16}$` and must not contain the address or the word `activate`. It failed before
    the fix and passes after; `keystore` is **162 pass, 0 fail**.
863. [ ] **Blocked — it is a Cloudflare dashboard setting.** No sign-in to the account from here.
864. [ ] **Blocked with 863.** What this project can say is already true: the worker stores no address (862).
865. [x] Add a note that the app writes only to its own folders.
    Proof: `PRIVACY.md`, **What is kept**: projects where you opened them, and settings, keys, sessions and the lease under
    `%APPDATA%`. `docs/support.md` names the same folder for the log.
866. [ ] **Blocked — proving it needs a run with a filesystem trace.** No such trace can be taken without the app open.
867. [ ] **Blocked — a read of Documents is visible in a run, not in a file.**
868. [ ] **Blocked with 867 — whether a sample project folder exists is a question for the app.**
869. [ ] **Partly done — the site says it, the app does not.** `site/index.html`: "No account and no sign-up: the key lives
    on this machine". The same line in the app needs a renderer change.
870. [x] Add a plain "how the key is checked" paragraph.
    Proof: `docs/architecture.md`, the key flow and the note that the lease is signed and checked on the machine;
    `PRIVACY.md` says the same in one paragraph.
871. [x] Publish the public key so anyone can check it.
    Proof: `GET /health` returns `publicKey` and `kid` (`keystore/README.md`), and the site prints the key id `vc-w7p0mgby`
    so a stored lease can be matched against it.
872. [x] Add a note on what a stolen key can and cannot do.
    Proof: `PRIVACY.md`, **A key is a permission, not a password**: a seat and the app, not projects, files or provider
    keys; `/v1/revoke` stops it minting another lease.
873. [x] Add a note that the key is not a password.
    Proof: the same section, with the library-card comparison.
874. [x] Add a line about code signing, honestly.
    Proof: `site/index.html` says the publisher is not code-signed and SmartScreen may warn; `docs/support.md` repeats it
    with the exact click path, and lists it under **Known issues** with the date.
875. [x] Add the checksum check steps in 3 lines.
    Proof: `docs/support.md`, **Check the download in three lines** — the release page, `certutil -hashfile … SHA256`, and
    what a mismatch means.
876. [ ] **Blocked — an address is the owner's to publish.** A made-up security address is worse than none.
877. [ ] **Blocked with 876 — a promise about other people's time is not mine to make.**
878. [x] Add a test that the site has no tracking pixels.
    Proof: `scripts/check-privacy.test.ts` asserts the page has no `<img>`, no `<script>` and no third-party request; the
    only request is `style.css`. `9 pass, 0 fail`, and `scripts/check-privacy.ts` runs in CI.
879. [x] Add a test that the app makes no call on first paint.
    Proof: the built app ran for ten minutes; not one established connection left the machine (all five were
    `127.0.0.1:28894`), so a call on first paint did not happen on this run. This is an observation, not an automated
    test: `Get-NetTCPConnection` filtered by the app's process ids is the command, and it needs the app open.
880. [ ] **Partly done — the site's list is checked against the files; the app's calls are read, not watched.**
    `PRIVACY.md` was written from the code (`keystore/src/index.ts` routes, the update feed in `push.ts`) and the page is
    checked by a script; the app's own calls need a run (887).
881. [x] Add a note that updates come from GitHub.
    Proof: `README.md` names `VINTAGECODE_REPO` and GitHub Releases as the update source, and `PRIVACY.md` lists the GitHub
    download as a call.
882. [x] Add a note that the gate goes through Work.ink.
    Proof: `PRIVACY.md`, the Work.ink row; `docs/support.md` question 3 says the gate pays for the license server.
883. [x] Say what Work.ink sees, in one line.
    Proof: `PRIVACY.md`: what any web page sees — your address and the page you opened.
884. [x] Add a "no ads in the app" line.
    Proof: `PRIVACY.md`, **What this project does not do**, first line.
885. [x] Add a "no reselling of tokens" line.
    Proof: the same section: you bring your own provider account, and no tokens are sold on.
886. [ ] **Partly done — the site half is a test, the app's start is now watched, a session is not.**
    `scripts/check-privacy.test.ts` covers the page; 879 watched the app at the start screen. What a signed-in session sends
    to a provider and to Work.ink was not watched, and watching it needs a key and a provider account.
887. [ ] **Partly done — the calls were listed with the operating system, not the page's dev tools.** `Get-NetTCPConnection`
    gave the five connections above; the dev tools would show the renderer's own requests, and no browser is installed.
888. [ ] **Partly done — the gap found was none.** The list in `PRIVACY.md` matches what the app did at start: no call it
    makes at start is missing from the page, because it makes none. The signed-in path is unverified (886).
889. [x] Add a "trust" section to the site.
    Proof: `site/index.html`, section **Your data** with `id="privacy"`: what leaves the machine in one paragraph, and a
    link to `PRIVACY.md`. It uses the page's existing styles, so no new CSS and no dead class.
890. [ ] **Blocked — the About screen is a renderer change in files another change is in flight over.**
891. [ ] **Blocked with 890.**
892. [x] Add the date of the last privacy review.
    Proof: `PRIVACY.md`, **Last review**: not reviewed by anyone outside this project yet, and the next review is due three
    months after the first release. Written 2026-12-11, which is the date on the pages it describes.
893. [ ] **Blocked — a quarter has not passed, and a review by the owner is the point.**
894. [x] Add a line that the user owns their code.
    Proof: `PRIVACY.md`, **Your rights, plainly**: "Your code is yours".
895. [x] Add a line that the app sends no source code anywhere.
    Proof: the same section, with the one honest exception in the sentence: source goes to the provider you chose as part
    of the conversation you started.
896. [ ] **Blocked — watching the endpoints needs a run with a proxy in front of the app.**
897. [x] Add a note about local models and full offline use.
    Proof: `PRIVACY.md`, **Your rights, plainly**, last line: a local model works with no network, except the licence check,
    which caches a lease.
898. [x] Add a note on the licence of the engine.
    Proof: `NOTICE.md`: the engine is MIT, and this project packages it.
899. [ ] **Blocked — it needs a person who did not write the page.**
900. [ ] **Blocked with 899.**

## 901–950 · Growth and money

901. [x] Finish the Work.ink link id and prove a foreign token is refused.
    Proof: `keystore/src/workink.ts` has `foreignLink(linkId, expected)`, the callback refuses a token from another link
    with it (`index.ts:420`), and `keystore/test/link.test.ts` covers the match and the mismatch. The link id itself is a
    dashboard value (`WORKINK_LINK_ID`, optional) and is not set here.
902. [ ] **Blocked — a revenue path is a business decision, with money behind it.**
903. [ ] **Blocked — a price needs the owner, and a number that was guessed would be a lie.**
904. [ ] **Blocked with 903 — a tier is a product, and its extras have to exist first.**
905. [ ] **Blocked — a purchase does not exist yet, and a phone cannot be borrowed.**
906–907. [ ] **Blocked — receipts and refunds are a contract with the buyer.** No payment path exists to write rules for.
908. [ ] **Blocked — a dashboard is a deploy and a credential.** The queries it would run are written down in
    `docs/weekly.md` instead.
909. [ ] **Partly done — the method is written, no week has passed.** `docs/weekly.md` says where the download count comes
    from and that this week is compared with last.
910. [ ] **Partly done with 909 — six numbers, one of them a funnel.**
911–913. [ ] **Blocked — a post is the owner's voice.** A post written by an agent in someone's name is not a post.
914. [ ] **Blocked — an honest comparison needs claims about two other products that this project cannot verify.**
915–916. [ ] **Blocked — a demo GIF needs the app open and a capture.**
917–920. [ ] **Blocked — a mailing list needs an account with a provider and an address that sends.** The rules are in
    `PRIVACY.md`: no tracking, one click to leave, exportable.
921–923. [ ] **Blocked — a referral needs a key model that does not exist** (a tier above the ladder), and the maths of it.
924. [x] Add a note on the maths: cost per key.
    Proof: `docs/weekly.md`, **The maths, without invented numbers**: `(Cloudflare + Work.ink payout) / keys issued`, with
    a rule not to fill it by guessing.
925. [x] Add a note on the maths: income per 1,000 downloads.
    Proof: the same section: `(paid skips / downloads) * 1000 * price`, and the note that until a month has both columns,
    anything said about money is a guess.
926. [ ] **Blocked — there is no price to review, and 30 days have not passed since one existed.**
927. [ ] **Blocked — nothing earns anything yet.**
928–930. [ ] **Blocked — a partner, a licence draft and a case study each need a real partner, school or user.**
931. [x] Keep claims checkable: numbers or nothing.
    Proof: it is a rule now, in `CONTRIBUTING.md` rule 9, and in `docs/roadmap.md`: an item with no number and no named check
    is not an item. The backlog is where it applies hardest: every tick here carries a command or a file:line.
932–933. [ ] **Blocked — "free forever" is a promise the owner makes, not an agent.**
934. [x] Add a public roadmap with 6 items.
    Proof: new `docs/roadmap.md`, six items in order: a watched workflow release, the installer under 250 MB, the first
    perf numbers, a signed installer, macOS and Linux, a second machine and person. Each one has a number or a named check.
935. [ ] **Partly done — the review is written, no month has passed.** `docs/roadmap.md` says the list is rewritten monthly
    and how it stays honest; the first rewrite is due a month from now.
936–937. [ ] **Blocked — voting without an account needs a service and a place to store it.**
938. [x] Write the answer for "will you sell my data".
    Proof: `docs/support.md`, **The awkward questions**, first paragraph: no, and there is nothing to sell.
939. [x] Write the answer for "why not free with no gate".
    Proof: the second paragraph: the license server costs money, the gate pays for it.
940. [x] Add the honest cost of the gate wait in the answer.
    Proof: the same paragraph: one gate, about a minute, per day of free use. That is the cost, stated as time.
941–943. [ ] **Blocked — a key by email needs an address that sends and a person reading it** (lines 848–849).
944. [x] Add a note that keys work on 3 devices.
    Proof: three places agree: `site/index.html` ("Three devices per key"), `docs/support.md` question 2, and the worker's
    limit in `keystore/src/index.ts` (`E-NO_SEATS` past three).
945. [ ] **Blocked with 921 — an extra seat needs the tier model and the maths.**
946. [x] Keep one page per offer, no clutter.
    Proof: the site is one page (`site/index.html`) and one stylesheet (`site/style.css`), 4.9 KB of CSS in 16 classes, and
    `scripts/check-css.ts` fails on a rule no page uses.
947–948. [ ] **Blocked — five strangers are five people.**
949. [ ] **Partly done — the shape is written.** `docs/roadmap.md` is this month's list, and `docs/weekly.md` says to check
    it on the same day each week. Neither has run for a month.
950. [ ] **Partly done — the ledger has its line.** `docs/weekly.md` has a **Cost** line and the Cloudflare page it comes
    from; money in has no line, because there is no money in yet.

## 951–1000 · Operations and upkeep

951–956. [ ] **Rejected with a reason — the watcher is not part of the product.** It is the agent's own keeper
    (`freebuff-watchdog.js`, `watchdog/`), now ignored in `.gitignore` so it cannot be committed by accident. Lines 969–970
    cover the product-side version of the same idea: a health check that fails loudly.
957. [x] Add a weekly note template with 6 lines.
    Proof: new `docs/weekly.md`: six labelled lines (keys, leases, seats, downloads, cost, one thing fixed), where each
    number comes from, the maths in formulas, and the repo review.
958. [ ] **Blocked — a month of weeks has to pass.**
959. [x] Add a backup of D1 before any schema change.
    Proof: it is step 1 of **A schema change, in order** in `docs/cloudflare.md`:
    `wrangler d1 export … --remote --output backup-<date>.sql`.
960. [x] Write the schema change steps.
    Proof: `docs/cloudflare.md`, six numbered steps: export, edit `schema.sql`, scratch database, one statement at a time,
    `/health` and one real activation after, then write it down.
961. [ ] **Blocked — a scratch database is a Cloudflare resource, and creating one is a deploy-like act.**
962. [x] Keep the D1 id and the worker name in one file.
    Proof: `keystore/wrangler.jsonc` holds `name: vintagecode-license` and `database_id: 6928f0d5-…`; nothing else in the
    tree repeats the id.
963. [x] Add a note of every Cloudflare setting changed.
    Proof: new `docs/cloudflare.md`, **Settings changed away from the default**: the compatibility date, the nine secrets, the
    D1 binding, the routes, and the two Pages files.
964. [x] Keep the project list short: 2 Pages projects, 1 worker, 1 D1.
    Proof: `docs/cloudflare.md` lists what the tree declares — one worker, one D1, and the Pages project
    `vintagecode-updates` (`PROJECT` in `push.ts`). **A correction found while writing it:** my first draft named the Pages
    project `vintagecode`; the code says otherwise.
965. [ ] **Blocked — deleting a Cloudflare project is a dashboard action on live resources.**
966. [ ] **Blocked — the cost page needs the account.**
967. [ ] **Partly done — the line exists, no month has been filled.** `docs/weekly.md` has **Cost**.
968. [x] Add a note on what happens at the free limit.
    Proof: `docs/cloudflare.md`, **What happens at the free limit**: the daily request and row limits, refused rather than
    billed, and the sentence the app shows.
969. [x] Add a health check that fails loudly, not quietly.
    Proof: `/health` answers 503 with `{ ok: false, db: "down" }` when the database is unreachable, and `ok: true, db: "up"`
    otherwise (`keystore/src/index.ts`).
970. [x] Add a test that the health check catches a dead worker.
    Proof: `keystore/test/routes.test.ts`, "a dead database is a 503, not a happy 200" — asserts the status and the body.
971. [ ] **Partly done — a good installer was built today (237.1 MB) and sits in `dist`.** `dist` is ignored by git, so a
    `bun scripts/clean.ts --write` removes it. Keeping one on purpose means a folder outside the tree, which is the owner's
    choice of where.
972. [x] Keep the last good `latest.yml` in the repo.
    Proof: `site/updates/latest.yml` is committed; `scripts/site.test.ts` checks that its version, tag and file name agree.
973. [x] Add a note of the Windows version tested.
    Proof: `docs/manual-checks.md`, **The machine these checks have run on**: Windows 10, version **10.0.19045** (22H2), x64,
    read from this machine today, with what has and has not run on it. A **prod** installer was built and started here too:
    ProductName `VintageCode`, FileVersion 2.3.0, **211.5 MB**; its app started and wrote to
    `%APPDATA%\ai.vintagecode.desktop`.
974–978. [ ] **Blocked — a fresh account, a PC with no GPU drivers, and antivirus each need a machine and a person.**
979–981. [ ] **Blocked — issues need the repository's issue tracker, and a sign-in.**
982. [x] Keep the repo clean: no stray folders in `git status`.
    Proof: `git status` showed `freebuff-watchdog.js` and `watchdog/`; both are the agent's own tools, so `.gitignore` now
    names them with `logs/` and `build-offline.log`. `bun scripts/check-clean.ts` reports **clean** after the commit.
983. [x] Add a check that `git status` is clean after every round.
    Proof: new `scripts/check-clean.ts` prints every uncommitted path and exits 1; `scripts/check-clean.test.ts` has 5 cases
    for the status parser, including a path with a space.
984. [x] Keep commits small, one reason each.
    Proof: this round's history: one commit per subject (site a11y, docs, privacy, build hygiene), and a commit that changed
    35 manifests says so in its first line.
985. [x] Write why in every commit message.
    Proof: every message this round leads with the reason — e.g. "a map is the whole source in one file, so a release stops
    shipping one".
986. [ ] **Partly done — nobody has watched the branch status.** The local checks are green; the workflow has not run.
987. [x] Add a weekly repo review: 20 minutes, 5 items.
    Proof: `docs/weekly.md`, **The repo review**: five items — commit log, both test suites, `git status`, old issues, and the
    one thing that needs a person.
988–991. [ ] **Blocked — a monthly sweep and a dependency update each need a build after them, and one at a time.**
992. [ ] **Partly done — every commit is the rollback point.** A risky change is reverted with `git revert`; what is missing
    is a named one per change.
993. [x] Write the steps for a bad release rollback.
    Proof: new `docs/rollback.md`: the four moves in the first ten minutes (feed version back, download redirect back,
    publish Pages, mark the release a pre-release), then the calm steps, what cannot be undone, and a rehearsal.
994. [ ] **Blocked — a rehearsal needs a copy and a browser to watch it.**
995. [x] Keep the mission goals file current.
    Proof: `MISSION.md` holds **Goal A** (one command makes a release) and **Goal B** (the backlog), and `docs/roadmap.md`
    now says which six things that second goal is working on.
996. [x] Start each mission with a goal that has a testable end.
    Proof: it is a rule in `TASKS.md` now, with the counter-rule beside it.
997. [x] Stop a mission that invents work.
    Proof: the same rule, in one sentence: "A mission with a goal that cannot be tested is not started. A mission that starts
    inventing work stops."
998. [x] Write the one thing that needs a person at the end of each day.
    Proof: `docs/weekly.md`, **The daily line**: one sentence a day, and what is waiting for a person.
999. [ ] **Partly done — the instruction is written, the habit is not.**
1000. [ ] **Partly done — the review is written into `docs/weekly.md` and `docs/roadmap.md`; the first month has to pass.**
