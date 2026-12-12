# VintageCode license service

One Work.ink gate mints a free key. This worker is the server side of the screen in the app: it
sends the browser to Work.ink, verifies the token that comes back, mints a key, and signs the lease
the app checks offline.

## Endpoints

| path | what it does |
| --- | --- |
| `GET /health` | `{ok, publicKey, kid, version, uptime, db, gate, base}`. `db: down` is a 503. `gate` names the token check in use: `verify` when an API key is configured, `isValid` when it is not. `base` is `PUBLIC_BASE_URL`, the gate's return path |
| `GET /version` | `{name, version}` — the running build id, the same value `/health` reports |
| `GET /v1/status?uid=` | the ladder for this device as the gate screen polls it |
| `GET /v1/gate/workink/start?uid=` | builds a per-device return URL and redirects to the Work.ink link |
| `GET /v1/gate/workink/callback?uid=&token=` | verifies the Work.ink token and mints the key |
| `GET /v1/gate/workink/status?uid=` | the same ladder the gate screen polls; identical to `/v1/status` |
| `GET /v1/gate/workink/blocked` | a help page for a blocker or a network rule that stopped the gate link. Mints nothing |
| `GET /v1/claim?uid=` | `202` + ladder while waiting, `{ready, key}` when the key exists |
| `GET /v1/key/<key>` | support lookup: `found`, `live`, `hours`, `ends`, `ladder`. Never returns a device id. `429` past 20 calls per address per 10 minutes |
| `POST /v1/activate` | `{key, hwid}` to `{lease}`. `429` + `retry-after` past 20 calls per address per 10 minutes |
| `POST /v1/activate?dry=1` | signs a one-minute lease and writes nothing. Header `x-dry-token` only, and the route is a 404 unless `DRY_TOKEN` is set |
| `GET /v1/key/<key>/devices` | the seats a key holds, oldest first, with the limit. Device ids only, no key |
| `DELETE /v1/key/<key>/devices/<id>` | frees one seat, so a replaced machine stops holding one. `404 no_seat` when the id holds none |
| `POST /v1/revoke` | `{key, reason?}` stops a key from minting another lease. Header `x-admin-token` only, and the route is a 404 unless `ADMIN_TOKEN` is set |
| `GET /v1/stats?weeks=12` | `{weeks: [{week, keys}], total, asked}` — new keys per Monday-start UTC week, newest first. Reads `created_at` only: no key, no device id. Header `x-admin-token` only, and a 404 unless `ADMIN_TOKEN` is set. The same numbers from a terminal: `bun run weekly` |

Every JSON error carries a `code` next to `error`, so a support ticket with one string is enough to
find the request: `{"error":"invalid_key","code":"E-INVALID_KEY"}`.

The ladder is 24 hours after one gate, 36 after two, 42 after three. A key allows three devices and
expires after 365 days. A lease lasts the key's ladder hours.

`/v1/activate` and `/v1/key/<key>` are the only routes that take a caller-supplied value and answer
whether it exists, so they are the only ones rate-limited. The counter is a fixed window in the
`throttle` table, bumped in one statement. If that table is missing the limiter fails open: a limiter
outage must not become a customer outage, and 31^20 key entropy already makes guessing hopeless. Rows
from dead windows are swept on the first hit of a live one, so the table stays small without a cron.

## Deploy

```bash
cd keystore
bun install
bunx wrangler login
bunx wrangler d1 create vintagecode-license          # paste the id into wrangler.jsonc
bunx wrangler d1 execute vintagecode-license --remote --file schema.sql
bun run keys                                        # prints the pair and the commands below
bun run scan                                        # builds the worker and fails if a secret shape is inside it
bun run local                                       # applies schema.sql to the local D1 and names the tables
bun run restore                                     # exports the local D1, wipes it, restores, and compares the rows
bun run weekly                                      # new keys per week from the live D1: one column, no personal data
bunx wrangler secret put LICENSE_PRIVATE_KEY
bunx wrangler secret put LICENSE_PUBLIC_KEY
bunx wrangler secret put LICENSE_KID
bunx wrangler secret put PUBLIC_BASE_URL             # this worker's host, no trailing slash — must resolve
bunx wrangler secret put WORKINK_API_KEY             # Work.ink → For Developers → API Keys
bunx wrangler secret put WORKINK_LINK_ID             # optional, from the Work.ink dashboard
bunx wrangler secret put HWID_SALT                   # optional; salts the device hash (see below)
bunx wrangler secret put ADMIN_TOKEN                 # optional; the only credential /v1/revoke takes
bunx wrangler secret put APP_ORIGIN                  # optional; extra CORS origin, for a dev renderer only
bunx wrangler deploy
```

`bunx wrangler dev` runs it at `http://127.0.0.1:8787`, which is what the app uses by default.

Schema changes are additive and use `IF NOT EXISTS`, so an existing database is upgraded by running
the same `d1 execute` line again. The `throttle` table came in with the activation limiter; a deploy
that skips it still serves, because the limiter fails open, but the route stays unlimited until the
statement runs.

**Device ids in D1:** the `devices` table holds a keyed hash of the app's device id (`vh-` plus 32 hex), not
the id. The hash answers the one question the server asks — has this machine taken a seat on this key — and
a copy of the table says nothing about which machines use the app. Sixteen bytes is far past any collision
for a shop this size, and HMAC with `HWID_SALT` means the id cannot be worked out from a row. The lease
still carries the id itself: it is signed, and only the machine that sent it reads it. Rows written before
this change hold the bare id; activate and the seat release accept both, so nobody loses a seat.

**Regions:** Cloudflare runs the worker in every region by itself; there is no region to pick and no
second deployment. D1 is one primary database with replicas that Cloudflare manages.

## Watch a live run

The worker has observability on. To see requests as they arrive:

```bash
cd keystore
bunx wrangler tail vintagecode-license
```

`GET /health` answers `{ok, publicKey, kid, version, uptime, db, gate, base}`; when `db` is `down` it is a
503, so a monitor sees it. `gate` is the cheap tell for a deploy that lost its Work.ink key: `verify`
means the strict check is in use, `isValid` means the key is missing and the gate is on the public
check. A rejected key shows up as `verify` too, and the callback logs
`work.ink rejected the server API key; falling back to the public token check` at that moment.

`base` is `PUBLIC_BASE_URL` verbatim. It is the address Work.ink sends a finished visitor back to, so
an empty or wrong value here completes the gate and then strands the person on a dead page — and the
worker cannot tell from the inside whether the host resolves. `base` being right is a prerequisite for
one successful end-to-end gate run, not a substitute for it.

## Back up and restore

```bash
cd keystore
bunx wrangler d1 export vintagecode-license --remote --output backup.sql
bunx wrangler d1 execute vintagecode-license --remote --file backup.sql   # into an empty database
```

The export holds the schema plus one INSERT per row (1.6 KB for the current data), so a fresh
database restores from it as is.

## Rotate the signing key

1. `bun run keys` prints a new pair and key id.
2. `bunx wrangler secret put LICENSE_PRIVATE_KEY` and paste the new private key.
3. `bunx wrangler secret put LICENSE_PUBLIC_KEY` and paste the new public key.
4. `bunx wrangler secret put LICENSE_KID` and paste the new id.
5. Put the new public key and kid in `src/packages/desktop/src/renderer/license/config.ts`, then ship a build.

Leases signed with the old key stop verifying as soon as step 5 ships, so rotate only when a build is
ready to go out.

## Work.ink

1. Create a publisher account at <https://dashboard.work.ink>.
2. Create a link. The destination does not matter: the worker overrides it for every device with the
   Link Override API. Turn on **Key System** for that link.
3. The link is already set in `wrangler.jsonc` (`WORKINK_LINK`). Change it there if you make a new one.
4. Open **For Developers → Key System** and note the link id, then set `WORKINK_LINK_ID`. This stops
   a token from a different link from minting a key. Without it, any valid token from the account is
   accepted.
5. Earnings and payouts are handled in the same dashboard.

Tokens are verified with `GET https://work.ink/_api/v2/token/verify/<token>?deleteToken=1` and the
`X-Api-Key` header, so a token works once, cannot be replayed, and must belong to this account.
Without `WORKINK_API_KEY` the worker falls back to the public endpoint. The key is a server secret:
`keystore/.dev.vars` holds it for local runs and is gitignored.

## Build the app against it

```bash
cd src/packages/desktop
OPENCODE_CHANNEL=prod \
VITE_VINTAGECODE_LICENSE_URL=https://license.example.com \
VITE_VINTAGECODE_LICENSE_KEY=<public key from `bun run keys`> \
  bunx electron-vite build
```

Set the same URL and key in the `push.bat` environment for a release build. The placeholder in
`src/packages/desktop/src/renderer/license/config.ts` will not verify a lease.

## Test

```bash
bun test
```

The lease test signs with this worker's key and verifies with the desktop app's own verifier, so a
format drift fails here first.
