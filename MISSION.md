# Mission goal

Freebuff has a built-in way to keep working without a new message: **mission mode**.
Type `/mission` in the chat, paste one goal below, set effort 5, and start.
A judge model then writes the next prompt for the agent each time a turn ends, until the
goal is met or the work needs you.

The judge stops on a real blocker instead of guessing. That is why the three items at the
bottom stay open until you act.

## State on 2026-12-11

- Public download works: release `v2.2.8` has the installer, and `releases/latest`
  answers `302` to the tag.
- Update feed works: `https://vintagecode-updates.pages.dev/latest.yml` answers `200`,
  and the file URL behind it answers `302` then `206` with real bytes.
- The site says Windows is ready and the other platforms are soon.
- The first real key gate inside the installed app works: the app unlocked with a 24-hour key,
  and the ladder answers 1 of 3 with 36 hours next.
- Still blocked by a person: the GitHub billing lock (blocks macOS and Linux builds) and the Work.ink
  API key rotation (the old key was typed in chat).
- The daily list is `UPGRADES-AUTO.md`: 100 items that need no person.

## Goal A — one command makes a release, no GitHub Actions (paste this)

```
Make a repeatable release path that does not depend on GitHub Actions.

Done when all of these are true and shown with real output:
1. One script at scripts/release/local-release.sh (bash) or a bun script does the whole
   job: build the Windows installer for a version, create the GitHub release if the tag has
   none, upload the installer, the .blockmap and latest.yml as assets, write the new tag
   into site/updates/_redirects and site/updates/latest.yml, deploy both Cloudflare Pages
   projects (vintagecode and vintagecode-updates), then check with curl that
   releases/latest answers 302, latest.yml answers 200, and the installer answers 206.
2. It reads the GitHub token from git credential fill. It never prints the token.
3. It has a --dry-run flag that prints each step and changes nothing.
4. Run it with --dry-run and show the output. Do not publish a second version.
5. README or TASKS.md says how to use it, in 10 lines or less.
Do not change the live key server or the D1 data.
If a step needs a person (GitHub billing, a key gate click), stop and say so.
```

## Goal B — work the 1000-item backlog (paste this instead of the old Goal B)

```
Work through UPGRADES.md and keep the repo green.

Done when all of these are true and shown with real output:
1. Pick the first unchecked line in UPGRADES.md, do it, run its check, tick it, and write
   the proof next to it. One commit per item, with a message that says why.
2. Skip a line that needs a person: mark it blocked and move on. Do not invent work.
3. Desktop typecheck has 0 errors and every test file that covers changed code passes.
4. Stop after 20 items in one mission and write a short report: done, blocked, next.
```

## Goal B — the older version, keep for a short session (paste this)

```
Work through every open, unblocked item in TASKS.md and keep the checks green.

Done when all of these are true and shown with real output:
1. Desktop typecheck has 0 errors: cd src/packages/desktop && bun run typecheck
2. These pass: src/renderer/license/verify.test.ts, the reset machine test in
   src/packages/app, and all of keystore/.
3. Every change is one commit on main whose message says why, pushed to main.
4. TASKS.md is true, and each closed item says what proved it.
Stop instead of inventing work when only blocked items remain.
```

## What stays blocked

The canonical list is **The person-only items** in `UPGRADES.md`. These five, and nothing
else, need a person; `TASKS.md` under **Open** carries the same five.

- **GitHub billing** — Actions cannot run, so macOS and Linux builds do not exist. Fix:
  <https://github.com/settings/billing>, then run the `release` workflow.
- **One real key gate inside the installed app** — it needs a person to click the Work.ink
  link. Until then, the fixed gate is checked by tests and by the live key server only.
- **The second and third gate on one device** — needs one person to sit through them, to see
  36 and then 42 hours.
- **The reset flow on a clean machine** — no saved route, no Tor, then one with a dead saved
  route that must relaunch on a direct route once.
- **`WORKINK_LINK_ID`** — comes from the Work.ink dashboard (Key System → link). Optional.

## Why not a skill that types "continue"

A skill is text the agent reads; it cannot send a message to the chat. The CLI has no
headless mode, and the app only starts a turn from a message or from mission mode. Mission
mode is the supported way to do this, and it is better than a timer: the judge stops when
the goal is met, so it does not spend hours on filler.
