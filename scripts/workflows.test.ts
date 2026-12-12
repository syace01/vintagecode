import { describe, expect, test } from "bun:test"
import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

/**
 * A workflow that does not parse runs nothing, and the failure shows up as a red tick after a release rather than at
 * the desk. Every file is parsed with Bun's own YAML reader, and the parts a workflow needs are checked by name.
 */
const DIR = join(import.meta.dir, "..", ".github", "workflows")
const files = readdirSync(DIR).filter((name) => name.endsWith(".yml") || name.endsWith(".yaml"))

type Workflow = {
  on?: unknown
  jobs?: Record<string, { "runs-on"?: string; steps?: Array<Record<string, unknown>> }>
  permissions?: unknown
}

const parsed = files.map((name) => ({ name, doc: Bun.YAML.parse(readFileSync(join(DIR, name), "utf8")) as Workflow }))

describe("the workflows", () => {
  test("there is at least one, and every one parses", () => {
    expect(files.length).toBeGreaterThan(2)
    for (const file of parsed) expect({ name: file.name, doc: typeof file.doc }).toEqual({ name: file.name, doc: "object" })
  })

  test("each one says what starts it", () => {
    for (const { name, doc } of parsed) expect({ name, trigger: doc.on !== undefined }).toEqual({ name, trigger: true })
  })

  test("each job names a runner and has steps", () => {
    for (const { name, doc } of parsed) {
      const jobs = doc.jobs ?? {}

      expect({ name, jobs: Object.keys(jobs).length > 0 }).toEqual({ name, jobs: true })

      for (const [job, body] of Object.entries(jobs)) {
        expect({ name, job, runsOn: typeof body["runs-on"] }).toEqual({ name, job, runsOn: "string" })
        expect({ name, job, steps: Array.isArray(body.steps) }).toEqual({ name, job, steps: true })
      }
    }
  })

  test("every job that runs bun pins the same version from one file", () => {
    // The pin lives in `.bun-version`; `latest` would make a release depend on the day it ran.
    for (const { name, doc } of parsed) {
      for (const [job, body] of Object.entries(doc.jobs ?? {})) {
        const setup = (body.steps ?? []).find((step) => String(step.uses ?? "").startsWith("oven-sh/setup-bun"))

        if (!setup) continue
        expect({ name, job, pin: JSON.stringify(setup.with) }).toEqual({
          name,
          job,
          pin: JSON.stringify({ "bun-version-file": ".bun-version" }),
        })
      }
    }
  })

  test("a release builds the bundled CLI before it packages the app", () => {
    // `afterPack` throws when the CLI is missing, so a job that packages without building it fails after two minutes.
    const release = parsed.find((file) => file.name.startsWith("release"))!

    for (const [job, body] of Object.entries(release.doc.jobs ?? {})) {
      const text = (body.steps ?? []).map((step) => `${String(step.name ?? "")} ${String(step.run ?? "")}`).join("\n")
      const packages = /electron-builder|push\.ts/.test(text)

      if (!packages) continue

      const cli = text.indexOf("packages/cli build")
      const pack = Math.max(text.indexOf("electron-builder"), text.indexOf("push.ts"))

      expect({ job, buildsCliFirst: cli >= 0 && cli < pack }).toEqual({ job, buildsCliFirst: true })
    }
  })

  test("a release publishes the feed, because an unpublished feed never reaches an installed app", () => {
    const release = parsed.find((file) => file.name.startsWith("release"))!
    const text = JSON.stringify(release.doc)

    const runsPush = text.includes("push.ts")

    expect({ runsPush }).toEqual({ runsPush: true })
    // `--deploy` is what runs `wrangler pages deploy`; without it the feed stays on the runner.
    expect({ deploy: /push\.ts[^"]*--deploy/.test(text) }).toEqual({ deploy: true })
    expect({ token: text.includes("CLOUDFLARE_API_TOKEN") && text.includes("CLOUDFLARE_ACCOUNT_ID") }).toEqual({ token: true })
  })

  test("a release writes its version back, or the next release bumps a stale number", () => {
    const release = parsed.find((file) => file.name.startsWith("release"))!
    const text = JSON.stringify(release.doc)

    expect({ commits: /git commit -m/.test(text) && /\[skip ci\]/.test(text) }).toEqual({ commits: true })
    // The manifests move without the lockfile, the next frozen install fails.
    expect({ lockfile: /bun install/.test(text) && /src\/bun\.lock/.test(text) }).toEqual({ lockfile: true })
  })

  test("the checks run the typecheck and the key store tests, not only the release", () => {
    const checks = parsed.find((file) => file.name.startsWith("checks"))!
    const text = JSON.stringify(checks.doc)

    expect({ typecheck: text.includes("typecheck") }).toEqual({ typecheck: true })
    expect({ keystore: text.includes("keystore") && text.includes("bun test") }).toEqual({ keystore: true })
  })

  test("a contributor runs what the checks run, so the list in CONTRIBUTING omits none", () => {
    // It used to name six of the ten scripts checks.yml runs, so a push that passed locally could fail in CI.
    const checks = parsed.find((file) => file.name.startsWith("checks"))!
    const named = new Set([...JSON.stringify(checks.doc).matchAll(/scripts\/([a-z-]+\.ts)/g)].map((match) => match[1]!))
    const contributing = readFileSync(join(import.meta.dir, "..", "CONTRIBUTING.md"), "utf8")

    expect(named.size).toBeGreaterThan(5)
    for (const name of named) expect({ name, listed: contributing.includes(name) }).toEqual({ name, listed: true })
  })

  test("no workflow prints a secret", () => {
    for (const { name } of parsed) {
      const text = readFileSync(join(DIR, name), "utf8")

      // A secret may be passed as an environment variable or as `with:`, never echoed by a step.
      expect({ name, echo: /echo[^\n]*\$\{\{\s*secrets\./i.test(text) }).toEqual({ name, echo: false })
    }
  })
})
