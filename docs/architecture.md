# One page of architecture

Three parts, one key server.

- **The app** (`src/packages/desktop`): an Electron window around the opencode engine. It holds the provider keys, the
  projects and the sessions, and it talks to the key server only for a licence.
- **The engine** (`src/packages/*`): the coding agent, a local process the window starts. It talks to the provider the
  person chose, and to nothing else.
- **The key server** (`keystore/`): a Cloudflare Worker with a D1 database. It mints keys after a gate, and answers
  whether a key is valid for this device.

## The key flow, in plain text

```
app                     worker (keystore)              Work.ink
 |                            |                            |
 |-- POST /v1/gate/workink/start ->|                       |
 |<- { url } -----------------|                            |
 |-- open the gate in a browser --------------------------->|
 |                            |<------- callback ---------|
 |                            |  marks the gate done       |
 |-- GET  /v1/gate/workink/status ->|                      |
 |<- { key, hours } ----------|                            |
 |-- POST /v1/activate { key, device hash } ->|            |
 |<- { lease, signed } -------|                            |
 |  stores the lease         |                            |
```

The device is a hash (`vh-…`) of the hardware, made before it leaves the machine. The worker stores the hash, never the
raw id.

## What goes where

| Data | Where it lives | Leaves the machine? |
| --- | --- | --- |
| Projects and files | where you opened them | no |
| Provider keys | the app's settings folder | only to that provider |
| Sessions and messages | the app's settings folder | only to that provider |
| Saved lease | the app's settings folder | it is re-checked with the worker |
| Device hash | the worker's `devices` table | yes, hashed |
| Logs | `%APPDATA%\<app>\logs\<run>` | no; only if you export and send them |
| Crash dumps | the app's `Crashpad` folder | no; upload is off |

## The D1 tables

`keystore/schema.sql` is the source; this is what each column is for.

| Table | Columns | What it holds |
| --- | --- | --- |
| `gates` | `uid`, `checkpoints`, `updated_at` | one row per gate a device finished; `checkpoints` is how many, and that number picks the hours |
| `pending` | `uid`, `key`, `hours`, `created_at` | a key minted by a gate and not yet collected by the app |
| `keys` | `key`, `uid`, `hours`, `created_at`, `expires_at` | the keys that exist, and when each ends |
| `devices` | `key`, `hwid`, `first_seen` | which device has which key; three rows per key at most |
| `throttle` | `bucket`, `window`, `count` | request counts, to refuse a flood |
| `revoked` | `key_id`, `revoked_at`, `reason` | keys that must not work again |

## The routes of the worker

| Route | Method | Answer |
| --- | --- | --- |
| `/health` | GET | `{ ok }`, the one route the kill switch leaves open |
| `/version` | GET | the build the worker runs |
| `/v1/status` | GET | whether verification is configured |
| `/v1/gate/workink/start` | POST | the gate URL to open |
| `/v1/gate/workink/callback` | GET | Work.ink's return; marks the gate done |
| `/v1/gate/workink/status` | GET | the minted key, if the gate is done |
| `/v1/claim` | GET | a key for a claim code |
| `/v1/activate` | POST | a signed lease for this device |
| `/v1/revoke` | POST | revokes a key |
| seat paths | GET, POST | list and drop a seat |

A wrong method answers **E-METHOD_NOT_ALLOWED**; an unknown path answers **E-NOT_FOUND**.

## The error codes

`keystore/src/errors.ts` holds the list, and a test fails if the worker uses a name outside it:

`bad_request`, `device`, `disabled`, `expired`, `gate_unconfigured`, `invalid_key`, `method_not_allowed`, `no_seat`,
`no_seats`, `not_found`, `revoked`, `server`, `too_large`, `too_many`.

On the wire a code is `E-` and the name in capitals: `device` becomes `E-DEVICE`. The app maps each to one sentence, so a
code without a sentence lands as "something went wrong".
