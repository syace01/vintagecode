---
name: keep-working
description: Continue the VintageCode work list on your own. Use when the user says continue, keep working, keep going, go on, or asks the agent to work without new instructions.
---

# Keep working

The user wants work to go on without a new instruction each time. This skill is the loop.

## Steps

1. Read `TASKS.md`. Take the first item under **Open** that is not marked blocked.
2. Investigate before you edit: read the files the item names.
3. Make the change. Keep it small and on the item.
4. Run the check that proves the item:
   - desktop code: `cd src/packages/desktop && bun run typecheck`
   - reset button: `cd src/packages/app && bun test --conditions=solid --isolate --preload ../ui/test/solid-jsx.ts --preload ./happydom.ts ./src/shell/usage-reset/machine.test.ts`
   - key server: `cd keystore && bun test`
   - live key server: `curl -s https://vintagecode-license.vintagecode.workers.dev/health`
5. A failing check is fixed, never skipped.
6. Commit one item in one commit, push to `main`, and tick the item in `TASKS.md` (mark it done and say what proved it).
7. Go to step 1 for the next item.

## Rules

- If every open item is blocked, stop and say which block you hit. Do not invent work.
- Never print a secret. Secrets live in `keystore/.dev.vars` and in Cloudflare secrets.
- Do not change data in the live D1 database beyond a test device you created.
- Do not push a release, tag, or deploy unless the item asks for it.
- End the message with what you changed, what passed, and what you could not check.
