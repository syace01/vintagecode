# Work list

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

- [ ] **Blocked — GitHub billing.** Actions cannot run: "your account is locked due to a
      billing issue". Fix at <https://github.com/settings/billing>, then run the `release`
      workflow. This makes the public downloads for Windows, macOS and Linux.
- [ ] **Blocked — R2.** Cloudflare needs R2 switched on in the dashboard before the
      installer can be hosted and linked from the site.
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
