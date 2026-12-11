// VintageCode license service.
//
// One Work.ink gate mints a free key. The app opens /v1/gate/workink/start, Work.ink returns to
// /v1/gate/workink/callback with a token, that token is verified against Work.ink, and a key is
// stashed for the device. The app polls /v1/claim and activates with /v1/activate, which returns a
// signed lease the app checks offline forever after.
//
// The desktop app calls /v1/claim and /v1/activate from its renderer, so every JSON response carries
// CORS headers; the gate pages are ordinary browser redirects.

import { ladder, nextStep, parseTiers, TIERS } from "./ladder"
import { signLease } from "./lease"
import { consumeToken, overrideDestination } from "./workink"

type Statement = {
  bind(...values: unknown[]): Statement
  first<Value>(): Promise<Value | null>
  run(): Promise<unknown>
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
}

type Gate = { uid: string; checkpoints: number; updated_at: number }
type Pending = { uid: string; key: string; hours: number; created_at: number }
type KeyRow = { key: string; uid: string; hours: number; created_at: number; expires_at: number }

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type",
  "access-control-allow-methods": "GET,POST,OPTIONS",
}

const html = { "content-type": "text/html; charset=utf-8" }

// The paths this worker answers, and the methods each one takes. A wrong method gets a 405 with an
// `allow` header instead of a 404, so a client typo is named for what it is.
const routes: Record<string, string[]> = {
  "/health": ["GET"],
  "/version": ["GET"],
  "/v1/status": ["GET"],
  "/v1/gate/workink/start": ["GET"],
  "/v1/gate/workink/callback": ["GET"],
  "/v1/gate/workink/status": ["GET"],
  "/v1/claim": ["GET"],
  "/v1/activate": ["POST"],
}

const keyLookupPath = /^\/v1\/key\/([A-Za-z0-9-]{4,64})$/

function allowedMethods(pathname: string) {
  if (routes[pathname]) return routes[pathname]
  if (keyLookupPath.test(pathname)) return ["GET"]
  return undefined
}

// First request time, so `/health` can say how long this instance has answered. It is set on the
// first request, not at module load: Workers freeze the clock while the module is evaluated, so a
// module-level `Date.now()` reads 0.
let startedAt = 0

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)

    if (!startedAt) startedAt = Date.now()

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors })

    try {
      const allowed = allowedMethods(url.pathname)

      if (allowed && !allowed.includes(request.method)) {
        return new Response(JSON.stringify({ error: "method_not_allowed", code: errorCode("method_not_allowed") }), {
          status: 405,
          headers: { ...cors, "content-type": "application/json", allow: allowed.join(", ") },
        })
      }

      if (url.pathname === "/health") return await health(env)

      if (url.pathname === "/version") {
        return json({ name: "vintagecode-license", version: env.CF_VERSION_METADATA?.id ?? env.VERSION ?? "dev" })
      }

      if (url.pathname === "/v1/status") return await status(url, env)

      const keyPath = url.pathname.match(keyLookupPath)
      if (keyPath) return await lookup(keyPath[1]!, env)

      if (url.pathname === "/v1/gate/workink/start") return await start(url, env)

      if (url.pathname === "/v1/gate/workink/callback") return await callback(url, env)

      if (url.pathname === "/v1/gate/workink/status") return await status(url, env)

      if (url.pathname === "/v1/claim") return await claim(url, env)

      if (url.pathname === "/v1/activate" && request.method === "POST") return await activate(request, url, env)

      return json({ error: "not_found" }, 404)
    } catch (error) {
      console.error("license request failed", { path: url.pathname, error: String(error) })
      return json({ error: "server" }, 500)
    }
  },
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
    },
    db === "up" ? 200 : 503,
  )
}

// `/v1/key/<key>` is the support lookup: is this key live, when does it end, and where is it on the
// ladder. It never returns the device ids, so a key holder learns nothing about other machines.
async function lookup(raw: string, env: Env) {
  const key = raw.trim().toUpperCase()
  const row = await env.DB.prepare("SELECT key, uid, hours, created_at, expires_at FROM keys WHERE key = ?")
    .bind(key)
    .first<KeyRow>()

  if (!row) return json({ found: false, error: "invalid_key" }, 404)

  const gate = await env.DB.prepare("SELECT uid, checkpoints, updated_at FROM gates WHERE uid = ?")
    .bind(row.uid)
    .first<Gate>()

  return json({
    found: true,
    live: row.expires_at > Date.now(),
    hours: row.hours,
    created_at: row.created_at,
    ends_at: row.expires_at,
    ends: new Date(row.expires_at).toISOString(),
    ladder: ladder(gate?.checkpoints ?? 1, parseTiers(env.TIERS)),
  })
}

async function start(url: URL, env: Env) {
  const uid = deviceID(url)

  if (!uid) return json({ error: "bad_request" }, 400)
  if (!env.WORKINK_LINK) return json({ error: "gate_unconfigured" }, 500)

  const destination = `${trimSlash(env.PUBLIC_BASE_URL)}/v1/gate/workink/callback?uid=${encodeURIComponent(uid)}&token={TOKEN}`
  const sr = await overrideDestination(env.WORKINK_API_BASE, destination)

  return Response.redirect(`${env.WORKINK_LINK}${env.WORKINK_LINK.includes("?") ? "&" : "?"}sr=${sr}`, 302)
}

async function callback(url: URL, env: Env) {
  const uid = deviceID(url)
  const token = url.searchParams.get("token") ?? ""

  if (!uid || !token) return page("That link is incomplete", "Open the key screen in VintageCode and try again.", 400)

  let info: Awaited<ReturnType<typeof consumeToken>>

  try {
    info = await consumeToken(env.WORKINK_API_BASE, token, env.WORKINK_API_KEY)
  } catch (error) {
    console.error("work.ink rejected the server key", { error: String(error) })
    return page("Gate check failed", "The key service is not configured. Try again later.", 500)
  }

  if (!info) return page("That gate did not verify", "The link expired or was already used. Try again.", 400)

  if (env.WORKINK_LINK_ID && String(info.linkId ?? "") !== env.WORKINK_LINK_ID) {
    return page("That gate belongs to another link", "Use the button in VintageCode.", 400)
  }

  const now = Date.now()
  const current = await env.DB.prepare("SELECT uid, checkpoints, updated_at FROM gates WHERE uid = ?")
    .bind(uid)
    .first<Gate>()
  const last = await env.DB.prepare("SELECT expires_at FROM keys WHERE uid = ? ORDER BY created_at DESC LIMIT 1")
    .bind(uid)
    .first<{ expires_at: number }>()
  const tiers = parseTiers(env.TIERS)
  const step = nextStep(current?.checkpoints ?? 0, last !== null && last.expires_at <= now, tiers)
  const hours = tiers[step - 1] ?? TIERS[0]
  const key = newKey()
  const expires = now + Number(env.KEY_DAYS || 365) * 86_400_000

  await env.DB.prepare(
    "INSERT INTO gates (uid, checkpoints, updated_at) VALUES (?, ?, ?) ON CONFLICT(uid) DO UPDATE SET checkpoints = excluded.checkpoints, updated_at = excluded.updated_at",
  )
    .bind(uid, step, now)
    .run()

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
    `VintageCode now has ${hours} hours of free usage. Close this tab and go back to the app.`,
    200,
    `${hours}h unlocked`,
  )
}

async function status(url: URL, env: Env) {
  const uid = deviceID(url)

  if (!uid) return json({ error: "bad_request" }, 400)

  const gate = await env.DB.prepare("SELECT uid, checkpoints, updated_at FROM gates WHERE uid = ?")
    .bind(uid)
    .first<Gate>()

  return json(ladder(gate?.checkpoints ?? 0, parseTiers(env.TIERS)))
}

async function claim(url: URL, env: Env) {
  const uid = deviceID(url)

  if (!uid) return json({ error: "bad_request" }, 400)

  const gate = await env.DB.prepare("SELECT uid, checkpoints, updated_at FROM gates WHERE uid = ?")
    .bind(uid)
    .first<Gate>()
  const pending = await env.DB.prepare("SELECT uid, key, hours, created_at FROM pending WHERE uid = ?")
    .bind(uid)
    .first<Pending>()

  const tiers = parseTiers(env.TIERS)

  if (!pending) return json(ladder(gate?.checkpoints ?? 0, tiers), 202)

  return json({ ready: true, key: pending.key, ...ladder(gate?.checkpoints ?? 1, tiers) })
}

async function activate(request: Request, url: URL, env: Env) {
  const body = (await request.json().catch(() => undefined)) as { key?: string; hwid?: string } | undefined
  const key = body?.key?.trim()
  const hwid = body?.hwid?.trim()

  if (!key || !hwid) return json({ error: "bad_request" }, 400)
  if (hwid.length > 128) return json({ error: "bad_request" }, 400)

  // `?dry=1` signs a one-minute lease for a test device and touches no row: a deploy can be checked
  // without spending a seat or a real key.
  if (url.searchParams.get("dry") === "1") {
    const now = Math.floor(Date.now() / 1000)
    const lease = await signLease(env.LICENSE_PRIVATE_KEY, {
      v: 1,
      kid: env.LICENSE_KID,
      hwid: `dry-${hwid}`,
      plan: "dry-60s",
      iat: now,
      exp: now + 60,
      jti: crypto.randomUUID(),
    })

    return json({ lease, dry: true })
  }

  const row = await env.DB.prepare("SELECT key, uid, hours, created_at, expires_at FROM keys WHERE key = ?")
    .bind(key)
    .first<KeyRow>()

  if (!row) return json({ error: "invalid_key" }, 404)

  const now = Date.now()

  if (row.expires_at <= now) return json({ error: "expired" }, 403)

  const devices = await env.DB.prepare("SELECT hwid FROM devices WHERE key = ?").bind(key).all<{ hwid: string }>()
  const known = devices.results.some((device) => device.hwid === hwid)

  if (!known && devices.results.length >= Number(env.KEY_DEVICE_LIMIT || 3)) return json({ error: "no_seats" }, 403)

  if (!known) {
    await env.DB.prepare("INSERT OR IGNORE INTO devices (key, hwid, first_seen) VALUES (?, ?, ?)")
      .bind(key, hwid, now)
      .run()
  }

  await env.DB.prepare("DELETE FROM pending WHERE uid = ?").bind(row.uid).run()

  const exp = Math.min(Math.floor(now / 1000) + row.hours * 3_600, Math.floor(row.expires_at / 1000))
  const lease = await signLease(env.LICENSE_PRIVATE_KEY, {
    v: 1,
    kid: env.LICENSE_KID,
    hwid,
    plan: `free-${row.hours}h`,
    iat: Math.floor(now / 1000),
    exp,
    jti: crypto.randomUUID(),
  })

  return json({ lease })
}

function deviceID(url: URL) {
  const uid = (url.searchParams.get("uid") ?? "").trim()

  if (!/^[A-Za-z0-9._-]{6,128}$/.test(uid)) return undefined

  return uid
}

// Excludes 0/O and 1/I/L: the key is read off a screen and typed by hand.
const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

function newKey() {
  const groups = Array.from({ length: 4 }, () =>
    Array.from({ length: 5 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join(""),
  )

  return `VC-${groups.join("-")}`
}

function trimSlash(value: string) {
  return value.replace(/\/+$/, "")
}

// Every error carries a short code next to its text, so support can ask for one string and a log
// search finds it: `{"error":"expired","code":"E-EXPIRED"}`.
function errorCode(error: string) {
  return "E-" + error.toUpperCase()
}

function json(body: unknown, status = 200) {
  const data =
    body && typeof body === "object" && "error" in body && typeof (body as { error: unknown }).error === "string"
      ? { ...(body as Record<string, unknown>), code: errorCode((body as { error: string }).error) }
      : body

  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "content-type": "application/json" },
  })
}

function page(title: string, message: string, status: number, chip?: string) {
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
</style>
</head>
<body>
<main>
  <div class="brand"><span class="dot"></span><span>VintageCode</span></div>
  <h1>${escape(title)}</h1>
  <p>${escape(message)}</p>
  ${chip ? `<div class="chip">${escape(chip)}</div>` : ""}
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
