// Copies the desktop version to every other manifest in the workspace.
//
// `push.ts` bumps `packages/desktop/package.json` and then runs this, so a release cannot go out with the installer on
// one number and the engine on another. The walk lives in `scripts/version.ts`, which is also the command a person runs
// by hand; this file is the one-line door the release uses.
import { agree, set, versions, TRUTH } from "../../scripts/version"

const list = versions()
const truth = list.find((item) => item.file === TRUTH)?.version

if (!truth) {
  console.error(`sync workspace: ${TRUTH} has no version`)
  process.exit(1)
}

const written = set(truth)
const changed = written.filter((item) => item.changed)
const state = agree(list)

console.log(`sync workspace: ${truth} in ${written.length} manifest(s), ${changed.length} changed`)

for (const item of changed) console.log(`  wrote ${item.file}`)

if (!state.same && changed.length === 0) {
  console.error("sync workspace: the manifests still disagree after the write")
  process.exit(1)
}
