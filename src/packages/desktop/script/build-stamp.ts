// The commit a build came from, baked into the bundle as `import.meta.env.VINTAGECODE_COMMIT`.
//
// A version number says which release; the stamp says which commit. Without it, a build made from a dirty tree or from
// a branch that was never tagged is indistinguishable from the release beside it, and a bug report cannot be matched to
// the line of code that caused it.
//
// CI sets `VINTAGECODE_COMMIT` from the checkout. A local build falls back to `git rev-parse`, and a build from a
// folder with no git at all says `dev` rather than shipping an empty string.
import { execFileSync } from "node:child_process"

export const NO_COMMIT = "dev"

export function buildStamp(env: Record<string, string | undefined> = process.env, revParse = gitHead) {
  const given = (env.VINTAGECODE_COMMIT ?? "").trim()

  if (given) return given

  // A build must never fail because `git` is missing: the stamp is a label, not a step.
  try {
    return revParse().trim() || NO_COMMIT
  } catch {
    return NO_COMMIT
  }
}

function gitHead() {
  try {
    return execFileSync("git", ["rev-parse", "--short=7", "HEAD"], { encoding: "utf8" }).trim()
  } catch {
    return ""
  }
}
