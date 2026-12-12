// Builds the worker the way a deploy would, then refuses to pass if the result carries a secret
// shape. Run with `bun run scan`; it exits non-zero so a deploy step can stop on it.
import { findSecrets } from "../src/secret-scan"

const build = await Bun.build({ entrypoints: ["src/index.ts"], target: "browser", minify: false })

if (!build.success) {
  for (const log of build.logs) console.error(String(log))
  console.error("bundle scan: the worker did not build")

  process.exit(1)
}

const parts = await Promise.all(build.outputs.map((output) => output.text()))
const text = parts.join("\n")
const hits = findSecrets(text)

if (hits.length > 0) {
  console.error(`bundle scan: a secret shape is in the bundle: ${hits.join(", ")}`)
  process.exit(1)
}

console.log(`bundle scan: ${text.length} bytes, no secret shape found`)
