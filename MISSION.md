# Mission goal

Freebuff has a built-in way to keep working without a new message: **mission mode**.
Type `/mission` in the chat, paste one goal below, set effort 5, and start.
A judge model then writes the next prompt for the agent each time a turn ends, until the
goal is met or the work needs you.

The judge stops on a real blocker instead of guessing. That is why the two items at the
bottom stay open until you act.

## Goal A — get the fixed gate proven (paste this)

```
Prove the fixed license gate end to end and keep the repo green.

Done when all of these are true and shown with real output:
1. Desktop typecheck has 0 errors (cd src/packages/desktop && bun run typecheck).
2. These tests pass: src/renderer/license/verify.test.ts, the reset machine test in
   src/packages/app, and all of keystore/.
3. A fresh gate is completed against the live key server, and the lease that comes back
   verifies in the app with the full device id. Show the status, claim, activate and
   verify steps.
4. TASKS.md is up to date, and each closed item says what proved it.
Do not skip a failing check. Do not change the live D1 data except for one test device.
If a step needs a person (GitHub billing, Cloudflare R2), stop and say so.
```

## Goal B — autonomous cleanup, longer run (paste this)

```
Work through every open, unblocked item in TASKS.md and raise code health.

Done when all of these are true and shown with real output:
1. Every unblocked item in TASKS.md is done, ticked, and says what proved it.
2. Desktop typecheck has 0 errors and every test file that covers changed code passes.
3. Each change is one commit on main with a message that says why.
4. Blocked items are listed with the exact action the owner must take.
Stop instead of inventing work when only blocked items remain.
```

## What stays blocked

- **GitHub billing** — Actions cannot run, so no public Windows, macOS or Linux download
  exists. Fix: <https://github.com/settings/billing>, then run the `release` workflow.
- **Cloudflare R2** — off in the dashboard, so the 254 MB installer has no public link.

## Why not a skill that types "continue"

A skill is text the agent reads; it cannot send a message to the chat. The CLI has no
headless mode, and the app only starts a turn from a message or from mission mode. Mission
mode is the supported way to do this, and it is better than a timer: the judge stops when
the goal is met, so it does not spend hours on filler.
