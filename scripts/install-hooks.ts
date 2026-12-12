/**
 * An optional pre-push hook that runs the typecheck first.
 *
 * A type error that reaches the remote costs a round trip and, on a release branch, an installer. A hook stops it on
 * this machine. It is optional on purpose: a hook that a person did not ask for is a hook that gets deleted with
 * `--no-verify` on the first slow day, and then nobody trusts it.
 *
 * Install: bun scripts/install-hooks.ts
 * Remove:  bun scripts/install-hooks.ts --remove
 */
import { chmodSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..")
const HOOKS = join(ROOT, ".git", "hooks")
const HOOK = join(HOOKS, "pre-push")

/** The hook's own text, so a test can read it without writing into `.git`. */
export function hookText() {
  return `#!/bin/sh
# Installed by scripts/install-hooks.ts. Removes itself with: bun scripts/install-hooks.ts --remove
# A push is a promise that the tree compiles: the typecheck is the cheapest way to keep it.
set -e

root="$(git rev-parse --show-toplevel)"
echo "pre-push: typecheck"
(cd "$root/src/packages/desktop" && bun run typecheck) || {
  echo "pre-push: the typecheck failed, push stopped. Fix it, or push with --no-verify." >&2
  exit 1
}
`
}

if (import.meta.main) {
  if (process.argv.includes("--remove")) {
    rmSync(HOOK, { force: true })
    console.log("pre-push hook removed")
    process.exit(0)
  }

  if (!existsSync(join(ROOT, ".git"))) {
    console.error("No .git here: this is not a checkout.")
    process.exit(1)
  }

  mkdirSync(HOOKS, { recursive: true })
  writeFileSync(HOOK, hookText())

  try {
    chmodSync(HOOK, 0o755)
  } catch {
    // Windows has no executable bit; git for Windows runs the hook through sh anyway.
  }

  console.log(`Installed ${HOOK}`)
  console.log("It runs `bun run typecheck` before every push. Remove it with --remove.")
}
