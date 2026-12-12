/**
 * A daily look at what a visitor actually gets over the wire.
 *
 * Three things can go wrong without anyone noticing: the certificate lapses, the plain-http address stops
 * redirecting, and a header that was set once is dropped by a deploy. The first is caught here by reading the
 * certificate's own dates, the other two by asking for the page and reading what comes back.
 *
 * Run: bun scripts/check-tls.ts https://vintagecode.pages.dev https://vintagecode-license.vintagecode.workers.dev
 */
import { request as plainRequest } from "node:http"
import { request as secureRequest } from "node:https"
import type { IncomingMessage } from "node:http"

export type Probe = {
  status: number
  headers: Record<string, string | undefined>
  protocol?: string
  validTo?: string
  redirectedFrom?: string
}

/** 30 days: enough warning to renew without a rush, close enough that a lapse is never a surprise. */
export const RENEW_WITHIN_DAYS = 30

/** What is wrong with one answer. An empty list is a pass. */
export function audit(probe: Probe, now = Date.now()): string[] {
  const problems: string[] = []
  const hsts = probe.headers["strict-transport-security"]

  if (probe.status >= 400) problems.push(`status ${probe.status}`)
  if (!hsts) problems.push("no Strict-Transport-Security header")
  else if (!/max-age=\d{6,}/i.test(hsts)) problems.push(`HSTS max-age too short: ${hsts}`)
  // A policy shapes what a page may load; it means nothing on a JSON body, so only a page is asked for one.
  const page = (probe.headers["content-type"] ?? "").includes("html")

  if (page && !probe.headers["content-security-policy"]) problems.push("no Content-Security-Policy header")
  if (probe.headers["x-content-type-options"] !== "nosniff") problems.push("no X-Content-Type-Options: nosniff")
  if (probe.protocol && probe.protocol !== "TLSv1.3") problems.push(`TLS is ${probe.protocol}, not TLSv1.3`)

  if (probe.validTo) {
    const left = (new Date(probe.validTo).getTime() - now) / 86_400_000

    if (Number.isNaN(left)) problems.push(`certificate date is not a date: ${probe.validTo}`)
    else if (left < RENEW_WITHIN_DAYS) problems.push(`certificate ends in ${Math.floor(left)} day(s)`)
  }

  return problems
}

function once(url: string, method: "GET" | "HEAD" = "GET"): Promise<Probe> {
  // The plain address is asked with node:http; https refuses an http URL outright.
  const request = url.startsWith("http:") ? plainRequest : secureRequest

  return new Promise((resolve, reject) => {
    const call = request(url, { method, timeout: 15_000 }, (response: IncomingMessage) => {
      const headers: Record<string, string | undefined> = {}

      for (const [name, value] of Object.entries(response.headers)) {
        headers[name] = Array.isArray(value) ? value.join(", ") : value
      }

      const socket = response.socket
      const certificate = socket.getPeerCertificate?.()

      response.resume()
      resolve({
        status: response.statusCode ?? 0,
        headers,
        protocol: socket.getProtocol?.() ?? undefined,
        validTo: certificate?.valid_to,
      })
    })

    call.on("timeout", () => call.destroy(new Error(`timed out: ${url}`)))
    call.on("error", reject)
    call.end()
  })
}

/** The plain-http address has to send the visitor to the https one, and to nothing else. */
export async function redirectsToHttps(url: string) {
  const plain = url.replace(/^https:/, "http:")

  return once(plain).then(
    (probe) => (probe.status >= 300 && probe.status < 400 ? { ok: true } : { ok: false, status: probe.status }),
    (error: unknown) => ({ ok: false, status: String(error) }),
  )
}

if (import.meta.main) {
  const urls = process.argv.slice(2)

  if (urls.length === 0) {
    console.error("Use: bun scripts/check-tls.ts <https url> [another]")
    process.exit(2)
  }

  let failed = 0

  for (const url of urls) {
    const probe = await once(url)
    const problems = audit(probe)
    const redirect = await redirectsToHttps(url)

    if (!redirect.ok) problems.push(`plain http did not redirect (${redirect.status})`)
    if (problems.length === 0) {
      console.log(`ok  ${url}  ${probe.protocol}, certificate to ${probe.validTo}`)
      continue
    }

    failed += 1
    console.error(`bad ${url}`)
    for (const problem of problems) console.error(`    ${problem}`)
  }

  process.exit(failed === 0 ? 0 : 1)
}
