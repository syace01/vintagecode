// VintageCode license service.
//
// One Work.ink gate mints a free key. The app opens /v1/gate/workink/start, Work.ink returns to
// /v1/gate/workink/callback with a token, that token is verified against Work.ink, and a key is
// stashed for the device. The app polls /v1/claim and activates with /v1/activate, which returns a
// signed lease the app checks offline forever after.
//
// The desktop app calls /v1/claim and /v1/activate from its renderer, so every JSON response carries
// CORS headers; the gate pages are ordinary browser redirects.

import { readJsonBody } from "./body"
import { deviceHash } from "./device"
import { errorCode } from "./errors"
import { ladder, nextStep, parseTiers, TIERS } from "./ladder"
import { signLease } from "./lease"
import { keyId } from "./keyid"
import { redactToken } from "./log"
import { countByWeek } from "./weekly"
import { consumeToken, foreignLink, overrideDestination } from "./workink"

type Statement = {
  bind(...values: unknown[]): Statement
  first<Value>(): Promise<Value | null>
  run(): Promise<{ meta?: { changes?: number } } | unknown>
  all<Value>(): Promise<{ results: Value[] }>
}

type Database = { prepare(query: string): Statement }

type Env = {
  DB: Database
  VERSION?: string
  CF_VERSION_METADATA?: { id?: string }
  LICENSE_PRIVATE_KEY: string
  LICENSE_PUBLIC_KEY: string
  LICENSE_KID: string
  WORKINK_LINK: string
  WORKINK_LINK_ID?: string
  WORKINK_API_KEY?: string
  WORKINK_API_BASE: string
  PUBLIC_BASE_URL: string
  KEY_DEVICE_LIMIT: string
  KEY_DAYS: string
  TIERS?: string
  DRY_TOKEN?: string
  /** The only credential `/v1/revoke` takes. A Cloudflare secret; the route is a 404 without it. */
  ADMIN_TOKEN?: string
  /** Extra origins for CORS, comma separated. For a dev build's local renderer; unset in production. */
  APP_ORIGIN?: string
  HWID_SALT?: string
  KILL_SWITCH?: string
}

type Gate = { uid: string; checkpoints: number; updated_at: number; reset_at?: number | null }
type Pending = { uid: string; key: string; hours: number; created_at: number }
type KeyRow = { key: string; uid: string; hours: number; created_at: number; expires_at: number }

// The origins allowed to read an answer from a browser: the download site, and the desktop app's
// renderer, which loads from its own `oc://renderer` scheme (see main/windows/scheme.ts) and sends
// that as its origin. `APP_ORIGIN` adds one more for a dev build whose renderer runs on a local URL;
// it is unset in production. The header is not set here: `corsFor` adds it only for an allowed
// origin, so a page on another site cannot read a key or a seat list. A script needs no allow-origin
// at all, so curl and support tools are unaffected.
const allowedOrigins = ["https://vintagecode.pages.dev", "oc://renderer"]

function originAllowed(origin: string, env: Env) {
  if (allowedOrigins.includes(origin)) return true

  const extra = (env.APP_ORIGIN ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)

  return extra.includes(origin)
}

const cors = {
  "access-control-allow-headers": "content-type, x-dry-token",
  "access-control-allow-methods": "GET,POST,OPTIONS",
}

function corsFor(response: Response, origin: string | null, env: Env) {
  const headers = new Headers(response.headers)

  headers.delete("access-control-allow-origin")
  headers.append("vary", "origin")

  if (origin !== null && originAllowed(origin, env)) headers.set("access-control-allow-origin", origin)

  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

const html = { "content-type": "text/html; charset=utf-8" }

// The browser must not guess a type from the bytes, a link to this worker must not carry its path onward, and the
// host must be reached over https for a year after the first visit.
const safe = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
}

// The paths this worker answers, and the methods each one takes. A wrong method gets a 405 with an
// `allow` header instead of a 404, so a client typo is named for what it is.
const routes: Record<string, string[]> = {
  "/health": ["GET"],
  "/version": ["GET"],
  "/v1/status": ["GET"],
  "/v1/gate/workink/start": ["GET"],
  "/v1/gate/workink/callback": ["GET"],
  "/v1/gate/workink/blocked": ["GET"],
  "/v1/gate/workink/status": ["GET"],
  "/v1/claim": ["GET"],
  "/v1/activate": ["POST"],
  "/v1/revoke": ["POST"],
  "/v1/stats": ["GET"],
}

const keyLookupPath = /^\/v1\/key\/([A-Za-z0-9-]{4,64})$/
// The seat list sits under the key lookup: `/v1/key/<key>/devices`. The key is the credential, the
// same one `/v1/key/<key>` takes, so the list needs nothing else.
const seatPath = /^\/v1\/key\/([A-Za-z0-9-]{4,64})\/devices$/
// One seat by device id, so a person can free the machine they no longer use. Guarded by the key
// alone: it is the same credential the seat list takes.
const seatDropPath = /^\/v1\/key\/([A-Za-z0-9-]{4,64})\/devices\/([A-Za-z0-9-]{1,64})$/

// The app writes `vc-` and 32 hex characters for a device id, 35 in all, and that is the only shape
// it has ever written. A lease bound to anything else is one the app cannot check.
const deviceIDShape = /^vc-[a-f0-9]{32}$/

function killSwitchOn(env: Env) {
  const value = (env.KILL_SWITCH ?? "").trim().toLowerCase()

  return value === "1" || value === "on" || value === "true"
}

function allowedMethods(pathname: string) {
  if (routes[pathname]) return routes[pathname]
  if (seatDropPath.test(pathname)) return ["DELETE"]
  if (keyLookupPath.test(pathname) || seatPath.test(pathname)) return ["GET"]
  return undefined
}

// First request time, so `/health` can say how long this instance has answered. It is set on the
// first request, not at module load: Workers freeze the clock while the module is evaluated, so a
// module-level `Date.now()` reads 0.
let startedAt = 0

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    const started = Date.now()

    if (!startedAt) startedAt = Date.now()

    // A worker answers a plain-http request, and this one did: `http://…/health` returned 200 on 2026-12-12. A licence
    // and a seat list are not worth sending down a channel anyone can read, so a plain request is sent to the same
    // address over https, path and query included.
    if (url.protocol === "http:") {
      url.protocol = "https:"

      return new Response(null, { status: 308, headers: { ...safe, location: url.toString() } })
    }

    const response = corsFor(await dispatch(request, url, env), request.headers.get("origin"), env)

    // One line per request, in JSON, so a log query can chart route, status and time without
    // reading prose. The route is the branch that answered, not the URL, so a query string and a
    // key path never reach the log.
    console.log(
      JSON.stringify({
        event: "request",
        route: routeName(url.pathname, request.method),
        status: response.status,
        ms: Date.now() - started,
      }),
    )

    return response
  },
}

// The route a path lands on, for the request log. A key path is reported as its family, so the key
// itself cannot end up in a log line.
function routeName(pathname: string, method: string) {
  if (method === "OPTIONS") return "preflight"
  if (seatDropPath.test(pathname)) return "/v1/key/devices/delete"
  if (seatPath.test(pathname)) return "/v1/key/devices"
  if (keyLookupPath.test(pathname)) return "/v1/key"
  if (routes[pathname]) return pathname

  return "not_found"
}

// Everything the worker answers. It keeps its own try/catch, so this never throws: the caller gets
// a response to log in every case, including the 500 one.
async function dispatch(request: Request, url: URL, env: Env): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors })

  // The first step of the plan for a leaked key: one secret turns every route off except the health check, so the
  // signer stops minting leases in the same second the secret is set. `/health` stays up, because the person who set
  // the switch needs to see that it took effect. Nothing is deleted here: the data stays for the follow-up.
  if (killSwitchOn(env) && url.pathname !== "/health") {
    return json({ error: "disabled", code: errorCode("disabled") }, 503)
  }

  try {
    const allowed = allowedMethods(url.pathname)

    if (allowed && !allowed.includes(request.method)) {
      return new Response(JSON.stringify({ error: "method_not_allowed", code: errorCode("method_not_allowed") }), {
        status: 405,
        headers: { ...cors, ...safe, "content-type": "application/json", allow: allowed.join(", ") },
      })
    }

    if (url.pathname === "/health") return await health(env)

    if (url.pathname === "/version") {
      return json({ name: "vintagecode-license", version: env.CF_VERSION_METADATA?.id ?? env.VERSION ?? "dev" })
    }

    if (url.pathname === "/v1/status") return await status(url, env)

    const seatDrop = url.pathname.match(seatDropPath)
    if (seatDrop) return await dropSeat(seatDrop[1]!, seatDrop[2]!, request, env)

    const seatKey = url.pathname.match(seatPath)
    if (seatKey) return await seats(seatKey[1]!, request, env)

    const keyPath = url.pathname.match(keyLookupPath)
    if (keyPath) return await lookup(keyPath[1]!, request, env)

    if (url.pathname === "/v1/gate/workink/start") return await start(request, url, env)

    if (url.pathname === "/v1/gate/workink/callback") return await callback(url, env)

    if (url.pathname === "/v1/gate/workink/blocked") return blocked()

    if (url.pathname === "/v1/gate/workink/status") return await status(url, env)

    if (url.pathname === "/v1/claim") return await claim(url, env)

    if (url.pathname === "/v1/activate" && request.method === "POST") return await activate(request, url, env)

    if (url.pathname === "/v1/revoke" && request.method === "POST") return await revoke(request, env)

    if (url.pathname === "/v1/stats") return await stats(request, env)

    return json({ error: "not_found" }, 404)
  } catch (error) {
    // The route, not the path: a failing key lookup must not write the key into an error line.
    console.error("license request failed", { route: routeName(url.pathname, request.method), error: String(error) })
    return json({ error: "server" }, 500)
  }
}

// `/health` answers the watcher and the About dialog: is the database reachable, which build runs,
// and how long this instance has been up. A dead database is a 503, so a monitor cannot miss it.
async function health(env: Env) {
  let db = "down"

  try {
    await env.DB.prepare("SELECT 1 AS ok").first()
    db = "up"
  } catch (error) {
    console.error("health db check failed", { error: String(error) })
  }

  return json(
    {
      ok: db === "up",
      publicKey: env.LICENSE_PUBLIC_KEY,
      kid: env.LICENSE_KID,
      version: env.CF_VERSION_METADATA?.id ?? env.VERSION ?? "dev",
      uptime: startedAt ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0,
      db,
      // Which token check the gate will use. `verify` needs a live API key and can identify the
      // link; `isValid` is the keyless path. A deploy that lost its key shows up here instead of
      // being discovered by the first customer who cannot get in.
      gate: env.WORKINK_API_KEY ? "verify" : "isValid",
      // The return path Work.ink sends a finished visitor to. It is this worker's own public address,
      // not a secret, and a wrong one here completes the gate and then lands on nothing - which is
      // invisible from the outside. Empty means it was never set and the gate cannot complete at all.
      base: trimSlash(env.PUBLIC_BASE_URL ?? ""),
    },
    db === "up" ? 200 : 503,
  )
}

// `/v1/key/<key>` is the support lookup: is this key live, when does it end, and where is it on the
// ladder. It never returns the device ids, so a key holder learns nothing about other machines. It
// shares the limiter with `/v1/activate` because it is the other route that answers a yes or no
// about something the caller supplied, and a support desk never needs more than twenty a window.
async function lookup(raw: string, request: Request, env: Env) {
  if (await overLimit(env, `lookup:${clientIP(request)}`)) return tooMany()

  const key = raw.trim().toUpperCase()
  const row = await env.DB.prepare("SELECT key, uid, hours, created_at, expires_at FROM keys WHERE key = ?")
    .bind(key)
    .first<KeyRow>()

  if (!row) return json({ found: false, error: "invalid_key" }, 404)

  const { effective, tiers } = await ladderState(row.uid, env)

  return json({
    found: true,
    live: row.expires_at > Date.now(),
    hours: row.hours,
    created_at: row.created_at,
    ends_at: row.expires_at,
    ends: new Date(row.expires_at).toISOString(),
    ladder: ladder(effective, tiers),
  })
}

// One place decides the seat cap, so the number the seat list reports and the rule activate applies
// cannot drift apart. A mistyped `KEY_DEVICE_LIMIT` falls back to 3 rather than to NaN, which would
// make `COUNT(*) < NaN` false and refuse every device on the plan.
function seatLimit(env: Env) {
  const configured = Number(env.KEY_DEVICE_LIMIT || 3)

  return Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : 3
}

// The seats a key holds, oldest first, with the limit in force. A person needs this before they can
// ask which device to drop; it answers only for a key the database knows.
async function seats(raw: string, request: Request, env: Env) {
  if (await overLimit(env, `lookup:${clientIP(request)}`)) return tooMany()

  const key = raw.trim().toUpperCase()
  const row = await env.DB.prepare("SELECT key FROM keys WHERE key = ?").bind(key).first<{ key: string }>()

  if (!row) return json({ error: "invalid_key" }, 404)

  const limit = seatLimit(env)
  const rows = await env.DB.prepare("SELECT hwid, first_seen FROM devices WHERE key = ?")
    .bind(key)
    .all<{ hwid: string; first_seen: number }>()

  // Sorted here as well as in SQL, so the answer does not depend on the database's order.
  const devices = [...(rows.results ?? [])].sort((a, b) => a.first_seen - b.first_seen)

  return json({ key, limit, devices })
}

// Frees one seat, so the next machine can take it. A key that is expired still frees, because the
// person may be moving to another machine before they buy again, and deleting a row costs nothing.
async function dropSeat(rawKey: string, rawDevice: string, request: Request, env: Env) {
  // A write, so it counts against the activation budget: deleting seats in a loop is not a read.
  if (await overLimit(env, `activate:${clientIP(request)}`)) return tooMany()

  const key = rawKey.trim().toUpperCase()
  const row = await env.DB.prepare("SELECT key FROM keys WHERE key = ?").bind(key).first<{ key: string }>()

  if (!row) return json({ error: "invalid_key" }, 404)

  const hwid = rawDevice.trim().toLowerCase()

  // The app writes lower-case hex, but a person copying the id by hand may not.
  if (!deviceIDShape.test(hwid)) return json({ error: "device" }, 400)

  // Both shapes, one statement each: a row written before the hash change still holds the id itself, and that seat
  // has to free too.
  const shapes = [await deviceHash(hwid, env.HWID_SALT ?? ""), hwid]
  let removed = 0

  for (const shape of shapes) {
    const result = await env.DB.prepare("DELETE FROM devices WHERE key = ? AND hwid = ?").bind(key, shape).run()

    removed += Number((result as { meta?: { changes?: number } }).meta?.changes ?? 0)
  }

  // Nothing removed means the id never held a seat on this key. Saying so is clearer than `removed: 0`.
  if (!removed) return json({ error: "no_seat" }, 404)

  return json({ key, removed })
}

async function start(request: Request, url: URL, env: Env) {
  // A start asks Work.ink for a one-time link, so a flood is a bill and a ban risk, not just load.
  // It shares the activation counter: 20 per 10 minutes per address, which is stricter than the 20
  // a minute this line of the list asks for.
  if (await overLimit(env, `start:${clientIP(request)}`)) return tooMany()

  const uid = deviceID(url)

  if (!uid) return json({ error: "bad_request" }, 400)
  if (!env.WORKINK_LINK) return json({ error: "gate_unconfigured" }, 500)

  // `trimSlash` on an unset var throws, and even defaulted to "" the destination becomes
  // `/v1/gate/workink/callback`, which Work.ink resolves against its own host — the visitor finishes
  // the gate and is returned to work.ink. A missing return path is a deploy fault, not a visitor
  // fault, so it answers as one and says which value is missing.
  const base = trimSlash(env.PUBLIC_BASE_URL ?? "")

  if (!base) return json({ error: "gate_unconfigured", detail: "PUBLIC_BASE_URL" }, 500)

  const destination = `${base}/v1/gate/workink/callback?uid=${encodeURIComponent(uid)}&token={TOKEN}`
  const sr = await overrideDestination(env.WORKINK_API_BASE, destination)

  return Response.redirect(`${env.WORKINK_LINK}${env.WORKINK_LINK.includes("?") ? "&" : "?"}sr=${sr}`, 302)
}

// A page a person can read when the gate link does not open. From the app a blocker, a school network
// and a dead route look the same, so the page lists what to try instead of saying "error". It is not
// linked from the app yet: support sends this address, and the app's gate card has the address in
// `license/config.ts`.
function blocked() {
  return page(
    "The gate link did not open",
    "A blocker, a network rule or a school or work filter can stop the gate page. Turn the blocker off for this site, try another browser, or try another network, then start the gate again from VintageCode. No key was spent and nothing was charged.",
    200,
    "Nothing was charged",
  )
}

async function callback(url: URL, env: Env) {
  const uid = deviceID(url)
  const token = url.searchParams.get("token") ?? ""

  if (!uid || !token) return page("That link is incomplete", "Open the key screen in VintageCode and try again.", 400)

  const gate = await consumeToken(env.WORKINK_API_BASE, token, env.WORKINK_API_KEY)

  // One trace line per callback, with the token cut to its first characters. Support can match a
  // report to a gate attempt, and the line holds nothing that could be replayed.
  console.log(
    JSON.stringify({ event: "gate_callback", token: redactToken(token), result: gate.ok ? "ok" : gate.reason }),
  )

  if (!gate.ok) {
    if (gate.reason === "unavailable") {
      console.error("work.ink did not answer the token check")
      return page("Gate check failed", "The key service did not answer. Try again in a minute.", 503)
    }

    return page("That gate did not verify", "The link expired or was already used. Try again.", 400)
  }

  if (gate.degraded) console.warn("minted a key on the public token check; rotate WORKINK_API_KEY")

  const info = gate.info

  // `isValid` answers with a bare boolean and no `info`, so `linkId` is only asserted when Work.ink
  // actually returned one. The check guards the paid `verify` path; refusing every token because the
  // public fallback cannot identify the link would turn a stale key into a dead gate.
  if (foreignLink(info.linkId, env.WORKINK_LINK_ID)) {
    return page("That gate belongs to another link", "Use the button in VintageCode.", 400)
  }

  const now = Date.now()
  const { effective, tiers } = await ladderState(uid, env, now)
  const step = nextStep(effective, false, tiers)
  const hours = tiers[step - 1] ?? TIERS[0]
  const key = newKey()

  // A mistyped KEY_DAYS must not mint a key that never ends. Number("abc") is NaN, NaN lands in D1 as
  // NULL, and `NULL <= now` is NULL - falsy - so the expiry test would pass forever.
  const days = Number(env.KEY_DAYS)
  const expires = now + (Number.isFinite(days) && days > 0 && days <= 3650 ? days : 365) * 86_400_000

  await env.DB.prepare(
    "INSERT INTO gates (uid, checkpoints, updated_at) VALUES (?, ?, ?) ON CONFLICT(uid) DO UPDATE SET checkpoints = excluded.checkpoints, updated_at = excluded.updated_at",
  )
    .bind(uid, step, now)
    .run()

  await clearReset(uid, env)

  await env.DB.prepare("INSERT INTO keys (key, uid, hours, created_at, expires_at) VALUES (?, ?, ?, ?, ?)")
    .bind(key, uid, hours, now, expires)
    .run()

  await env.DB.prepare(
    "INSERT INTO pending (uid, key, hours, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(uid) DO UPDATE SET key = excluded.key, hours = excluded.hours, created_at = excluded.created_at",
  )
    .bind(uid, key, hours, now)
    .run()

  return page(
    "Key ready",
    `Your key is below, and the app receives it too. VintageCode now has ${hours} hours of free usage: close this tab and go back to the app.`,
    200,
    `${hours}h unlocked`,
    key,
  )
}

async function status(url: URL, env: Env) {
  const uid = deviceID(url)

  if (!uid) return json({ error: "bad_request" }, 400)

  const { effective, tiers, resetAt } = await ladderState(uid, env)

  // The ladder itself is computed; the reset time comes from the row, so a support call can say when
  // the ladder restarted instead of guessing from the last key's expiry.
  return json({ ...ladder(effective, tiers), resetAt })
}

async function claim(url: URL, env: Env) {
  const uid = deviceID(url)

  if (!uid) return json({ error: "bad_request" }, 400)

  const { effective, tiers } = await ladderState(uid, env)
  const pending = await env.DB.prepare("SELECT uid, key, hours, created_at FROM pending WHERE uid = ?")
    .bind(uid)
    .first<Pending>()

  if (!pending) return json(ladder(effective, tiers), 202)

  return json({ ready: true, key: pending.key, ...ladder(effective, tiers) })
}

async function activate(request: Request, url: URL, env: Env) {
  // 4 KB of JSON is the only body this route takes; a larger one is refused before it is parsed.
  const parsed = await readJsonBody(request)

  if (!parsed.ok) return json({ error: parsed.error }, parsed.status)
  const body = parsed.value as { key?: unknown; hwid?: unknown } | undefined

  // Types, not just presence. `123.trim()` throws, and a throw here becomes a 500 on a route anybody
  // can call with any body; a malformed request has to answer 400. The upper-case fold matches what
  // `/v1/key/<key>` already does, so a key pasted in lower case activates instead of 404ing.
  if (typeof body?.key !== "string" || typeof body?.hwid !== "string") return json({ error: "bad_request" }, 400)

  const key = body.key.trim().toUpperCase()
  // One canonical form for the device id. The app sends lower case, and folding here means a seat
  // taken by a client that did not cannot sit beside it as a second row for the same machine.
  const hwid = body.hwid.trim().toLowerCase()

  if (!key || key.length > 64 || !hwid || hwid.length > 128) return json({ error: "bad_request" }, 400)

  // A made-up id would take a seat and then fail the app's own check, because the app verifies the
  // lease against the id it holds. Refusing it here spends no seat and says which fault it is.
  if (!deviceIDShape.test(hwid)) return json({ error: "device" }, 400)

  // `?dry=1` signs a one-minute lease for a test device and touches no row: a deploy can be checked
  // without spending a seat or a real key. It is a signing oracle, so it stays closed unless the
  // deploy carries DRY_TOKEN; without that secret the route answers as if it does not exist.
  // The token is read from the header only. A query token lands in `wrangler tail`, the Workers log
  // and any proxy access log, which is a copy of a signing secret in a place nobody audits.
  if (url.searchParams.get("dry") === "1") {
    const token = request.headers.get("x-dry-token") ?? ""

    if (!env.DRY_TOKEN || token !== env.DRY_TOKEN) return json({ error: "not_found" }, 404)

    const now = Math.floor(Date.now() / 1000)
    const lease = await signLease(env.LICENSE_PRIVATE_KEY, {
      v: 1,
      kid: env.LICENSE_KID,
      hwid: `dry-${hwid}`,
      // The dry lease names its key too, so a deploy check exercises the same payload shape.
      keyId: await keyId(key),
      plan: "dry-60s",
      iat: now,
      exp: now + 60,
      jti: crypto.randomUUID(),
    })

    return json({ lease, dry: true })
  }

  // Every other route reads. This one takes a key and answers whether it exists, which makes it the
  // only place worth guessing at. The limit is per address and generous enough that a person
  // reinstalling on a new machine never meets it.
  if (await overLimit(env, `activate:${clientIP(request)}`)) return tooMany()

  const row = await env.DB.prepare("SELECT key, uid, hours, created_at, expires_at FROM keys WHERE key = ?")
    .bind(key)
    .first<KeyRow>()

  if (!row) return json({ error: "invalid_key" }, 404)

  const now = Date.now()

  if (row.expires_at <= now) return json({ error: "expired" }, 403)

  // A key that was stopped mints nothing more, on any machine. The lookup fails open: a database that
  // has not run the migration yet has no `revoked` table, and a missing table must not lock out every
  // customer. That is the same rule the rate limiter follows.
  if (await revoked(key, env)) return json({ error: "revoked" }, 403)

  // D1 holds the hash, never the id. A row written before this change still holds the id, so both shapes count as
  // this machine: a returning device keeps its seat and does not spend a second one.
  const stored = await deviceHash(hwid, env.HWID_SALT ?? "")
  const seen = (value: string) => value === stored || value === hwid
  const devices = await env.DB.prepare("SELECT hwid FROM devices WHERE key = ?").bind(key).all<{ hwid: string }>()
  const known = devices.results.some((device) => seen(device.hwid))

  if (!known) {
    // One statement decides the seat: the count and the insert cannot interleave with another
    // activation for the same key, so the limit holds under a race instead of being read first.
    const limit = seatLimit(env)
    const claimed = await env.DB.prepare(
      "INSERT OR IGNORE INTO devices (key, hwid, first_seen) SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM devices WHERE key = ?) < ?",
    )
      .bind(key, stored, now, key, limit)
      .run()
    const inserted = Number((claimed as { meta?: { changes?: number } }).meta?.changes ?? 0)

    if (inserted === 0) {
      const after = await env.DB.prepare("SELECT hwid FROM devices WHERE key = ?").bind(key).all<{ hwid: string }>()

      if (!after.results.some((device) => seen(device.hwid))) return json({ error: "no_seats" }, 403)
    }
  }

  await env.DB.prepare("DELETE FROM pending WHERE uid = ?").bind(row.uid).run()

  const exp = Math.min(Math.floor(now / 1000) + row.hours * 3_600, Math.floor(row.expires_at / 1000))
  const lease = await signLease(env.LICENSE_PRIVATE_KEY, {
    v: 1,
    kid: env.LICENSE_KID,
    hwid,
    // The key's short id, not the key. A revocation list can name it, and a lease that leaks still
    // gives nothing away.
    keyId: await keyId(key),
    plan: `free-${row.hours}h`,
    iat: Math.floor(now / 1000),
    exp,
    jti: crypto.randomUUID(),
  })

  return json({ lease })
}

// Stops a key from minting another lease, on any machine. The admin token is read from a header only:
// a query token would land in the Workers log and any proxy access log, which is a copy of an admin
// secret in a place nobody audits. Without the secret set, the route answers as if it did not exist.
async function revoke(request: Request, env: Env) {
  const token = request.headers.get("x-admin-token") ?? ""

  if (!env.ADMIN_TOKEN || token !== env.ADMIN_TOKEN) return json({ error: "not_found" }, 404)

  const body = (await request.json().catch(() => undefined)) as { key?: unknown; reason?: unknown } | undefined

  if (typeof body?.key !== "string") return json({ error: "bad_request" }, 400)

  const key = body.key.trim().toUpperCase()

  if (!key || key.length > 64) return json({ error: "bad_request" }, 400)

  const id = await keyId(key)
  const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 200) : null

  // Upserted, so revoking twice is not an error: the second call only refreshes the reason and time.
  await env.DB.prepare(
    "INSERT INTO revoked (key_id, revoked_at, reason) VALUES (?, ?, ?) ON CONFLICT(key_id) DO UPDATE SET reason = excluded.reason, revoked_at = excluded.revoked_at",
  )
    .bind(id, Date.now(), reason)
    .run()

  return json({ keyId: id, revoked: true })
}

// The weekly count of new keys, for the person who watches the money (UPGRADES.md item 113). It reads
// one column, `created_at`, and never the key or the owner id, so the answer holds no personal data.
// The admin token is read from a header only, like `/v1/revoke`: without the secret set, the route
// answers as if it did not exist.
async function stats(request: Request, env: Env) {
  const token = request.headers.get("x-admin-token") ?? ""

  if (!env.ADMIN_TOKEN || token !== env.ADMIN_TOKEN) return json({ error: "not_found" }, 404)

  // A year of weeks is plenty, and a query someone typed by hand cannot ask for a million rows.
  const asked = Number(new URL(request.url).searchParams.get("weeks") ?? 12)
  const weeks = Number.isFinite(asked) && asked > 0 ? Math.min(Math.floor(asked), 520) : 12

  const rows = await env.DB.prepare("SELECT created_at FROM keys ORDER BY created_at").all<{ created_at: number }>()
  const counted = countByWeek(
    (rows.results ?? []).map((row) => Number(row.created_at)),
    weeks,
  )

  return json({ weeks: counted, total: counted.reduce((sum, row) => sum + row.keys, 0), asked: weeks })
}

// True when the key's short id is in the revocation list. Any failure to read the list answers false,
// so a deploy that lands before the migration degrades to "nothing revoked" instead of an outage.
async function revoked(key: string, env: Env) {
  try {
    const row = await env.DB.prepare("SELECT key_id FROM revoked WHERE key_id = ?")
      .bind(await keyId(key))
      .first<{ key_id: string }>()

    return row !== null && row !== undefined
  } catch (error) {
    console.warn("revocation list unavailable; no key is revoked", { error: String(error) })

    return false
  }
}

const RATE_WINDOW_SECONDS = 600
const RATE_WINDOW_MS = RATE_WINDOW_SECONDS * 1000
const RATE_LIMIT = 20

// Cloudflare always sets `cf-connecting-ip` in front of a Worker; the fallback covers a local
// `wrangler dev` run, where every caller shares one bucket on purpose.
function clientIP(request: Request) {
  const forwarded = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? ""

  return forwarded.split(",")[0]?.trim() || "local"
}

// Fixed-window counter: one row per bucket per window, bumped in a single statement so two requests
// arriving together cannot both read "19". It fails open. A limiter that cannot read its own table
// must not lock a customer out of activation, and key entropy - 31^20 - already makes guessing
// hopeless, so the limit is there to stop the route being a free oracle, not to be the only wall.
//
// Dead windows are swept on the first hit of a new one: that is once per bucket per window, so the
// cost is one extra statement per ten minutes per caller instead of a cron nobody would ever wire
// up, and the table cannot grow without bound.
/**
 * The bucket name carries the caller's address. A raw address in a table is a record of who was here and when, so it is
 * hashed with the same salt as a device id and cut to 16 hex characters: the same caller in the same window still lands
 * on the same row, and the row says nothing about who the caller was.
 */
async function bucketKey(env: Env, bucket: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    // importKey refuses a zero-length key, and a limiter that throws is a limiter that fails open.
    new TextEncoder().encode(env.HWID_SALT || "vintagecode"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  )
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(bucket))

  return [...new Uint8Array(mac)].slice(0, 8).map((byte) => byte.toString(16).padStart(2, "0")).join("")
}

async function overLimit(env: Env, bucket: string, now = Date.now()) {
  const window = Math.floor(now / RATE_WINDOW_MS)

  try {
    const row = await env.DB.prepare(
      "INSERT INTO throttle (bucket, window, count) VALUES (?, ?, 1) " +
        "ON CONFLICT(bucket, window) DO UPDATE SET count = count + 1 RETURNING count",
    )
      .bind(await bucketKey(env, bucket), window)
      .first<{ count: number }>()

    const count = Number(row?.count ?? 0)

    if (count === 1) {
      // Best effort and deliberately unawaited: a sweep that fails must not fail the request, and
      // the next first-hit will try again.
      env.DB.prepare("DELETE FROM throttle WHERE window < ?")
        .bind(window)
        .run()
        .catch(() => {})
    }

    return count > RATE_LIMIT
  } catch (error) {
    console.warn("throttle table unavailable; the route is unlimited", { error: String(error) })
    return false
  }
}

function tooMany() {
  return json({ error: "too_many" }, 429, { "retry-after": String(RATE_WINDOW_SECONDS) })
}

function deviceID(url: URL) {
  const uid = (url.searchParams.get("uid") ?? "").trim()

  if (!/^[A-Za-z0-9._-]{6,128}$/.test(uid)) return undefined

  return uid
}

// The ladder a device is actually on right now. `callback()` pays a fresh first tier when the last
// key has expired, so every route that renders the ladder has to fold in the same expiry - otherwise
// a device that ran out is shown "42h, max" on the gate screen and is then handed 24h.
// Set once the database says the column is missing, so a deploy that lands before the ALTER does not
// retry — and log a warning — on every poll for the life of the isolate.
let resetColumnMissing = false

async function gateRow(uid: string, env: Env) {
  if (!resetColumnMissing) {
    try {
      return await env.DB.prepare("SELECT uid, checkpoints, updated_at, reset_at FROM gates WHERE uid = ?")
        .bind(uid)
        .first<Gate>()
    } catch (error) {
      resetColumnMissing = true
      console.warn("gates.reset_at is missing; the reset time is not kept", { error: String(error) })
    }
  }

  return await env.DB.prepare("SELECT uid, checkpoints, updated_at FROM gates WHERE uid = ?")
    .bind(uid)
    .first<Gate>()
}

async function ladderState(uid: string, env: Env, now = Date.now()) {
  // One read carries the reset stamp, so the steady state costs no write. The write below only runs
  // when the stamp is absent, which is once per reset rather than once per poll.
  const gate = await gateRow(uid, env)
  const last = await env.DB.prepare("SELECT expires_at FROM keys WHERE uid = ? ORDER BY created_at DESC LIMIT 1")
    .bind(uid)
    .first<{ expires_at: number }>()

  const expired = last !== null && last.expires_at <= now
  const stored = gate?.reset_at ?? null

  if (expired && gate && stored === null) await stampReset(uid, last.expires_at, env)

  return {
    effective: expired ? 0 : Math.max(gate?.checkpoints ?? 0, 0),
    expired,
    tiers: parseTiers(env.TIERS),
    resetAt: stored ?? (expired ? last.expires_at : null),
  }
}

// The reset is written once, by the first request that sees the expired key, and keeps the time of that
// expiry. A later poll reads the same value instead of recomputing it from the key table.
async function stampReset(uid: string, at: number, env: Env) {
  if (resetColumnMissing) return

  try {
    await env.DB.prepare("UPDATE gates SET reset_at = ? WHERE uid = ? AND reset_at IS NULL").bind(at, uid).run()
  } catch (error) {
    console.warn("gates.reset_at is missing; the reset time is not stored", { error: String(error) })
  }
}



// A completed gate starts the ladder again, so the old reset stamp no longer describes the row.
async function clearReset(uid: string, env: Env) {
  if (resetColumnMissing) return

  try {
    await env.DB.prepare("UPDATE gates SET reset_at = NULL WHERE uid = ?").bind(uid).run()
  } catch (error) {
    console.warn("gates.reset_at is missing; the reset time is not cleared", { error: String(error) })
  }
}

// Excludes 0/O and 1/I/L: the key is read off a screen and typed by hand.
const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

// The key is the only credential this product issues, so it comes from the platform CSPRNG rather
// than Math.random(). Bytes at or above the largest multiple of the alphabet length are rejected
// instead of folded with %: modulo over a 31-symbol alphabet over a 256-value byte favours the first
// eight symbols by about 3%.
function newKey() {
  const size = 4 * 5
  const ceiling = 256 - (256 % alphabet.length)
  const picked: string[] = []

  while (picked.length < size) {
    for (const byte of crypto.getRandomValues(new Uint8Array(size))) {
      if (byte >= ceiling) continue
      picked.push(alphabet[byte % alphabet.length]!)
      if (picked.length === size) break
    }
  }

  const groups = Array.from({ length: 4 }, (_, index) => picked.slice(index * 5, index * 5 + 5).join(""))

  return `VC-${groups.join("-")}`
}

function trimSlash(value: string) {
  return value.replace(/\/+$/, "")
}

// Every error carries a short code next to its text, so support can ask for one string and a log
// search finds it: `{"error":"expired","code":"E-EXPIRED"}`.


function json(body: unknown, status = 200, extra: Record<string, string> = {}) {
  const data =
    body && typeof body === "object" && "error" in body && typeof (body as { error: unknown }).error === "string"
      ? { ...(body as Record<string, unknown>), code: errorCode((body as { error: string }).error) }
      : body

  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, ...safe, "content-type": "application/json", ...extra },
  })
}

function page(title: string, message: string, status: number, chip?: string, key?: string) {
  return new Response(
    `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} - VintageCode</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #0b0d10; color: #e8eaed;
         font: 15px/1.55 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; padding: 24px; }
  main { width: min(440px, 100%); border: 1px solid #1f242b; border-radius: 18px; background: #0d1014; padding: 32px; }
  .brand { display: flex; align-items: center; gap: 8px; color: #9aa3ad; font-size: 12px; letter-spacing: .08em;
           text-transform: uppercase; }
  .dot { width: 9px; height: 9px; border-radius: 999px; background: #24e07a; box-shadow: 0 0 12px #24e07a; }
  h1 { margin: 20px 0 8px; font-size: 26px; letter-spacing: -.02em; }
  p { margin: 0; color: #9aa3ad; }
  .chip { display: inline-block; margin-top: 18px; border: 1px solid #24e07a; border-radius: 999px; padding: 3px 12px;
          color: #24e07a; font-size: 12px; font-weight: 600; }
  a { color: #24e07a; }
  .key { display: flex; align-items: center; gap: 10px; margin-top: 20px; padding: 12px 14px;
         border: 1px solid #1f242b; border-radius: 12px; background: #0b0d10; }
  .key code { flex: 1; font: 600 15px/1.4 ui-monospace, SFMono-Regular, Consolas, monospace;
              letter-spacing: .04em; color: #e8eaed; word-break: break-all; }
  .key button { border: 1px solid #24e07a; border-radius: 999px; background: none; color: #24e07a;
                font: 600 12px/1 ui-sans-serif, system-ui, sans-serif; padding: 8px 12px; cursor: pointer; }
</style>
</head>
<body>
<main>
  <div class="brand"><span class="dot"></span><span>VintageCode</span></div>
  <h1>${escape(title)}</h1>
  <p>${escape(message)}</p>
  ${chip ? `<div class="chip">${escape(chip)}</div>` : ""}
  ${
    key
      ? `<div class="key"><code id="keyvalue">${escape(key)}</code><button id="copy" type="button">Copy key</button></div>
  <script>
    // The clipboard needs a secure context and a tap, so a refusal falls back to selecting the text:
    // the person can then copy it by hand or long-press it on a phone.
    document.getElementById("copy")?.addEventListener("click", async (event) => {
      const button = event.currentTarget
      const value = document.getElementById("keyvalue")

      try {
        await navigator.clipboard.writeText(value.textContent)
        button.textContent = "Copied"
      } catch {
        const range = document.createRange()
        range.selectNodeContents(value)
        const selection = window.getSelection()
        selection.removeAllRanges()
        selection.addRange(range)
        button.textContent = "Press Ctrl+C"
      }
    })
  </script>`
      : ""
  }
</main>
</body>
</html>`,
    { status, headers: html },
  )
}

function escape(value: string) {
  return value.replace(/[&<>"]/g, (character) =>
    character === "&" ? "&amp;" : character === "<" ? "&lt;" : character === ">" ? "&gt;" : "&quot;",
  )
}
