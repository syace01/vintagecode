# VintageCode license service

One Work.ink gate mints a free key. This worker is the server side of the screen in the app: it
sends the browser to Work.ink, verifies the token that comes back, mints a key, and signs the lease
the app checks offline.

## Endpoints

| path | what it does |
| --- | --- |
| `GET /health` | prints the SPKI public key and key id |
| `GET /v1/gate/workink/start?uid=` | builds a per-device return URL and redirects to the Work.ink link |
| `GET /v1/gate/workink/callback?uid=&token=` | verifies the Work.ink token and mints the key |
| `GET /v1/gate/workink/status?uid=` | ladder for this device |
| `GET /v1/claim?uid=` | `202` + ladder while waiting, `{ready, key}` when the key exists |
| `POST /v1/activate` | `{key, hwid}` to `{lease}` |

The ladder is 24 hours after one gate, 36 after two, 42 after three. A key allows three devices and
expires after 365 days. A lease lasts the key's ladder hours.

## Deploy

```bash
cd keystore
bun install
bunx wrangler login
bunx wrangler d1 create vintagecode-license          # paste the id into wrangler.jsonc
bunx wrangler d1 execute vintagecode-license --remote --file schema.sql
bun run keys                                        # prints the pair and the commands below
bunx wrangler secret put LICENSE_PRIVATE_KEY
bunx wrangler secret put LICENSE_PUBLIC_KEY
bunx wrangler secret put LICENSE_KID
bunx wrangler secret put PUBLIC_BASE_URL             # https://license.example.com
bunx wrangler secret put WORKINK_API_KEY             # Work.ink → For Developers → API Keys
bunx wrangler secret put WORKINK_LINK_ID             # optional, from the Work.ink dashboard
bunx wrangler deploy
```

`bunx wrangler dev` runs it at `http://127.0.0.1:8787`, which is what the app uses by default.

**Regions:** Cloudflare runs the worker in every region by itself; there is no region to pick and no
second deployment. D1 is one primary database with replicas that Cloudflare manages.

## Watch a live run

The worker has observability on. To see requests as they arrive:

```bash
cd keystore
bunx wrangler tail vintagecode-license
```

`GET /health` answers `{ok, version, uptime, db}`; when `db` is `down` it is a 503, so a monitor sees it.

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
