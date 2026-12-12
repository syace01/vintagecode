# The live site, as it answers today (2026-12-12)

Checked from this machine with `curl`, no sign-in. This page records what the deployed thing does, next to what the
repository says it should do. It is the evidence behind the blocked lines in `UPGRADES.md`, and it is short on purpose.

## `vintagecode.pages.dev` — the landing page

```
HTTP/1.1 200 OK
content-type: text/html; charset=utf-8
referrer-policy: strict-origin-when-cross-origin
x-content-type-options: nosniff
```

**No `content-security-policy`. No `strict-transport-security`.** The two headers in `site/_headers` do not arrive. The two
that do arrive are the ones Cloudflare Pages adds on its own.

## `vintagecode-updates.pages.dev` — the feed

- `/` answers **302** to `https://vintagecode.pages.dev/`: `site/updates/_redirects` ends with
  `/*  https://vintagecode.pages.dev/:splat 302`, and that is the rule doing it.
- `/latest.yml` answers 200 with the feed: version **2.2.8**, the same file that is in the repository.
- No CSP and no HSTS here either.

## The download redirect was stale

`site/updates/_redirects` pointed `/vintagecode-desktop-win-x64.exe` at
`releases/download/v2.2.8/VintageCode-Setup-2.2.8-win-x64.exe` — the **previous tag**, and an **older asset name** (the
current release script uploads `vintagecode-desktop-win-x64-2.3.0.exe`). The feed names the bare file, so an installed app
would have downloaded a build older than the feed advertised, or a 404. `push.ts` now writes `_redirects` beside
`latest.yml`, from the same version (`src/script/redirects.ts`), so the two cannot disagree. The copy committed today is
still the old hand-written one; the next release replaces it.

## The feed folder held the installer itself, which Pages cannot take

`push.ts` copied the 211.5 MB installer into the folder it deploys to Pages. Cloudflare's
[limits page](https://developers.cloudflare.com/pages/platform/limits) says the largest single asset is **25 MiB**, and one
file over that stops the whole deploy. So the feed was never published, and a `latest.yml` that never updates is an app
that never updates. The copy is gone: the installer stays on the GitHub release, and `_redirects` sends both the bare name
and the versioned name (the one the feed's `path` carries) to that asset. A dry run now writes a **234 KB** folder
(`_redirects`, `latest.yml`, the blockmap), not a 211 MB one.

**Checked by running it** (2026-12-12, `--no-build --dry-run --version 2.3.0`, no deploy): the script wrote
`_redirects` naming `v2.3.0` and `vintagecode-desktop-win-x64-2.3.0.exe`, and `latest.yml` names the same asset and the
same version. The dry run also printed the Pages command it would have run:
`bunx wrangler pages deploy <out> --project-name vintagecode-updates --branch main`.

## Why the headers never arrive

`src/script/push.ts` deploys **`site/updates`** to the Pages project `vintagecode-updates`. The landing page is in
**`site/`**, one folder up, and `site/_headers` sits beside it. So:

1. `_headers` is never part of a deploy from this repository.
2. The page at `vintagecode.pages.dev` is served by a **second Pages project** whose deploy is not in this tree at all.
   That is why it is frozen at the headers Cloudflare adds and nothing else.

The page's own files are correct; nothing in the repository contradicts them. The deploy is what is missing.

## The two ways to fix it, and who decides

- **One project.** Put the page, the stylesheet and `_headers` inside `site/updates`, delete the catch-all redirect, and
  deploy one folder. One project, one deploy, headers arrive. The cost is a URL: the page moves to
  `vintagecode-updates.pages.dev`.
- **Two projects.** Keep the redirect and deploy `site/` to the `vintagecode` project as a second step in `push.ts`. The
  page keeps its address. The cost is a second deploy and a second project to remember.

Both change how the public site is hosted, so neither was done. `docs/cloudflare.md` says one Pages project; the truth
today is two, and the second one is not in this repository.

## What this means for the release

The feed says **2.2.8** and the download redirect points at the **v2.2.8** assets. `package.json` says **2.3.0**, which is
not released. That is consistent with a release that has not run yet, and it is the number a person sees today.
