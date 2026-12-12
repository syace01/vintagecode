# Privacy

Short version: your code, your provider keys and your sessions stay on your machine. The only server this project runs
sees a device hash and a key.

## What leaves the machine

| Call | When | What it sends |
| --- | --- | --- |
| Your model provider | every message you send | the conversation, to the provider you chose, with your own key |
| The key server, `/v1/gate/workink/start` | you press **Get a free key** | a device id, so the gate can be tied to this machine |
| Work.ink, in your browser | you finish the gate | what any web page sees: your address and the page you opened |
| The key server, `/v1/gate/workink/status` | while the gate screen is open | the device id; the answer is a key when the gate is done |
| The key server, `/v1/activate` | a key is collected | the key and a hash of this device |
| The key server, `/v1/key/…` | a reset or a support check | the key, and the seat list for that key |
| The update feed | at start, after the window is shown | nothing but the request; the feed names a version and a file |
| GitHub Releases | an update is found | the version you run, through the download |

Nothing else. There is no analytics service, no advertising script and no telemetry in the app or on the site.

## What is kept, and for how long

- **On your machine:** projects where you opened them; settings, provider keys, sessions and the lease under
  `%APPDATA%`. Yours to delete, and the uninstall keeps that folder on purpose.
- **On the key server:** the key, its end date, a hashed device id per seat (three at most), and a request counter per
  ten-minute window. The counter is keyed by a **hash of the address**, never the address; it is swept on the next window.
- **Logs:** the app writes a log per run and deletes runs older than seven days (`MAX_LOG_AGE_DAYS = 7`). It is not
  uploaded. **Help → Export debug logs** makes a zip you can choose to send.
- **Crash dumps:** written to the app's `Crashpad` folder, and the crash reporter runs with `uploadToServer: false`.

## The crash reporter in this build

The renderer can report errors to Sentry, but only when a DSN was baked in at build time. This project's desktop build
does not set `VITE_SENTRY_DSN`, so `initializeSentry` returns at its first line and nothing is sent. If a DSN is ever
added, this page must say so before the build ships.

## The device id

The app makes it, 128 random bits, and keeps it. The key server stores a keyed hash (`vh-…`) and can only answer "have I
seen this machine on this key". A copy of the database cannot be turned back into a device id without the salt.

## A key is a permission, not a password

A key lets one device use the app on this machine's seats. It does **not** unlock your projects, your provider keys or
any file: those live in your own folders and are never on the server. A key that leaks costs a seat until it is revoked,
and `/v1/revoke` stops it minting another lease. Treat it like a library card, not like a password you reuse.

## What this project does not do

- No ads, in the app or on the site.
- No selling or reselling of model tokens. You bring your own provider account.
- No bundling of another company's tracking, on any screen.
- No email, for anyone. The gate asks for nothing but your browser: no address, no name, no password. The key
  server's database has no email column, and `keystore/test/privacy.test.ts` fails if one is added or if a worker
  page grows an input field.

## Your rights, plainly

- **No account.** There is nothing to sign in to, so there is no profile to delete.
- **Your code is yours.** The app never sends source code anywhere except to the provider you chose, as part of the
  conversation you started.
- **Delete my data:** write to the support address in the release notes, and the key, its seats and its rows go within
  seven days. There is no other data to delete.
- **Offline is a real option.** Point the app at a local model and it works with no network at all, except the licence
  check, which caches a lease.

## Last review

Not reviewed yet by anyone outside this project. Next review due three months after the first release.

This page is not a contract; it is a description of the code, and the code is in this repository.
