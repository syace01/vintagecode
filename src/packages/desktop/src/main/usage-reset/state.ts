export * as UsageState from "./state"

import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { connect } from "node:net"
import { join } from "node:path"
import { app } from "electron"
import { Option, Schema } from "effect"

// The reset console is a separate process that outlives the app it closes. Three small files carry
// its work across that gap: the route it settled on, the outcome the relaunched app should show,
// and a lock so two presses cannot run two resets.
const Route = Schema.Struct({
  proxy: Schema.String,
  via: Schema.optionalKey(Schema.String),
  at: Schema.optionalKey(Schema.Number),
})

const Report = Schema.Struct({
  ok: Schema.Boolean,
  ip: Schema.optionalKey(Schema.String),
  previous: Schema.optionalKey(Schema.String),
  via: Schema.optionalKey(Schema.String),
  at: Schema.optionalKey(Schema.Number),
})

const RouteFile = Schema.fromJsonString(Route)
const ReportFile = Schema.fromJsonString(Report)

export type UsageResetReport = typeof Report.Type

const lockTimeout = 10 * 60_000

// Set by `apply`: which proxy this boot runs on, and whether it came from disk (so it can go stale)
// or from the environment the reset console handed the relaunch.
let applied: { proxy: string; saved: boolean } | undefined

export const paths = {
  route: () => file("usage-route.json"),
  report: () => file("usage-reset-report.json"),
  lock: () => file("usage-reset.lock"),
  log: () => file("usage-reset.log"),
}

/**
 * Picks the proxy this boot uses: the reset console's environment first, then the route a previous
 * reset saved. Applying it on every start is what the previous builds lacked: a start from the
 * shortcut returned to the address that had just run out of free usage.
 */
export function apply() {
  const fromEnvironment = process.env.VINTAGECODE_PROXY

  if (fromEnvironment) {
    applied = { proxy: fromEnvironment, saved: false }
    return fromEnvironment
  }

  const route = readRoute()

  if (!route) return undefined

  setProxy(route.proxy)
  applied = { proxy: route.proxy, saved: true }

  return route.proxy
}

/**
 * Runs once at boot, after Chromium has its proxy switch. A saved proxy that no longer answers would
 * leave the app with no network at all, so it is dropped and the app restarts on the direct route.
 * Removing the file first makes a second failure impossible.
 */
export async function check() {
  if (!applied?.saved) return
  if (await alive(applied.proxy)) return

  clearRoute()
  app.relaunch()
  app.exit(0)
}

export function clearRoute() {
  rmSync(paths.route(), { force: true })
  applied = undefined
}

/** True while another reset holds the lock. A crash leaves a stale file, so age and a live pid both matter. */
export function lockActive() {
  if (!existsSync(paths.lock())) return false

  try {
    const [pid, at] = readFileSync(paths.lock(), "utf8").trim().split(";")
    const other = Number(pid)
    const age = Date.now() - Number(at)

    if (!Number.isFinite(other) || other <= 0 || !Number.isFinite(age)) return false
    if (age > lockTimeout) return false

    process.kill(other, 0)

    return true
  } catch {
    return false
  }
}

/** The outcome the reset console left for this boot. Reading it removes it, so it shows once. */
export function takeReport(): UsageResetReport | null {
  const report = readReport()

  if (report) rmSync(paths.report(), { force: true })

  return report ?? null
}

/** The in-place path on macOS and Linux reports here, the way the console script reports on Windows. */
export function writeReport(report: Omit<UsageResetReport, "at">) {
  writeFileSync(paths.report(), JSON.stringify({ ...report, at: Date.now() }), "utf8")
}

function file(name: string) {
  return join(app.getPath("userData"), name)
}

function readText(path: string) {
  return readFileSync(path, "utf8").replace(/^\uFEFF/, "")
}

function readRoute() {
  if (!existsSync(paths.route())) return undefined

  return Option.getOrUndefined(Schema.decodeUnknownOption(RouteFile)(readText(paths.route())))
}

function readReport() {
  if (!existsSync(paths.report())) return undefined

  return Option.getOrUndefined(Schema.decodeUnknownOption(ReportFile)(readText(paths.report())))
}

function setProxy(proxy: string) {
  process.env.VINTAGECODE_PROXY = proxy
  process.env.HTTPS_PROXY = proxy
  process.env.HTTP_PROXY = proxy
  process.env.NO_PROXY = [...new Set([process.env.NO_PROXY, "127.0.0.1", "localhost", "::1"].filter(Boolean))]
    .flatMap((value) => (value ? [value.trim()] : []))
    .filter(Boolean)
    .join(",")
}

function alive(proxy: string) {
  const url = new URL(proxy)

  return new Promise<boolean>((resolve) => {
    const socket = connect({ host: url.hostname, port: Number(url.port) })

    const done = (value: boolean) => {
      socket.destroy()
      resolve(value)
    }

    socket.setTimeout(1_500)
    socket.once("connect", () => done(true))
    socket.once("timeout", () => done(false))
    socket.once("error", () => done(false))
  })
}
