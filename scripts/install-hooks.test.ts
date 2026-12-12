import { describe, expect, test } from "bun:test"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { hookText } from "./install-hooks"

const ROOT = join(import.meta.dir, "..")

describe("the pre-push hook", () => {
  test("it runs the typecheck", () => {
    expect(hookText()).toContain("bun run typecheck")
  })

  test("a failed typecheck stops the push", () => {
    expect(hookText()).toContain("exit 1")
    expect(hookText()).toContain("set -e")
  })

  test("it says how to remove it, and how to get past it once", () => {
    expect(hookText()).toContain("--remove")
    expect(hookText()).toContain("--no-verify")
  })

  test("it works from any subfolder, because git decides where the hook runs", () => {
    expect(hookText()).toContain('git rev-parse --show-toplevel')
  })

  test("it is not installed by itself", () => {
    // The hook is a choice: a checkout that has one was asked for it.
    expect(existsSync(join(ROOT, ".git", "hooks", "pre-push"))).toBe(false)
  })
})
