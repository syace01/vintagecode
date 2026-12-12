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

**The cause is simpler than it looked: `site/` has not been deployed since `_headers` was added.** The page that answers is
an **older copy** of `site/index.html`:

| | live | this tree |
| --- | --- | --- |
| `index.html` | 5,009 bytes | 5,649 bytes |
| `style.css` | 4,669 bytes | 5,962 bytes |
| "Skip to content" | absent | present |
| "Your data" section | absent | present |

The title and the `h1` are the same, so it is an earlier version of the same page, not another page. So the skip link, the
"Your data" section, the 32 px targets and the darker `--faint` are **not live**, and neither is `_headers`. A deploy of
`site/` to the `vintagecode` project puts all of it up, headers included.

## `vintagecode-updates.pages.dev` — the feed

- `/` answers **302** to `https://vintagecode.pages.dev/`: `site/updates/_redirects` ends with
  `/*  https://vintagecode.pages.dev/:splat 302`, and that is the rule doing it.
- `/latest.yml` answers 200 with the feed: version **2.2.8**, the same file that is in the repository.
- No CSP and no HSTS here either.

## The download works today, but the redirect was written by hand

```
GET /vintagecode-desktop-win-x64.exe
  302 -> github.com/syace01/vintagecode/releases/download/v2.2.8/VintageCode-Setup-2.2.8-win-x64.exe
  200
```

It resolves because the feed and the redirect both say **2.2.8**, and that asset exists on the release. **A person can
download the app today.** I claimed earlier that this was broken; it is not, and this is the measurement that says so.

The gap is the next release. The redirect was edited by hand, and the release script uploads
`vintagecode-desktop-win-x64-<version>.exe`, not the `VintageCode-Setup-...` name in the redirect. Left alone, the release
would move the feed to the new version and leave the download on the old tag. `push.ts` now writes `_redirects` beside
`latest.yml`, from the same version (`src/script/redirects.ts`), and covers both names. The copy committed today is still
the hand-written one; the next release replaces it.

## The feed folder held the installer itself, which Pages cannot take

`push.ts` copied the 211.5 MB installer into the folder it deploys to Pages. Cloudflare's
[limits page](https://developers.cloudflare.com/pages/platform/limits) says the largest single asset is **25 MiB**, and one
file over that stops the whole deploy. So a deploy from `push.ts` would have failed — and the live feed was published by
`local-release.sh`, which never copied the installer, which is why the feed answers today. The copy is gone: the installer stays on the GitHub release, and `_redirects` sends both the bare name
and the versioned name (the one the feed's `path` carries) to that asset. A dry run now writes a **234 KB** folder
(`_redirects`, `latest.yml`, the blockmap), not a 211 MB one.

**Checked by running it** (2026-12-12, `--no-build --dry-run --version 2.3.0`, no deploy): the script wrote
`_redirects` naming `v2.3.0` and `vintagecode-desktop-win-x64-2.3.0.exe`, and `latest.yml` names the same asset and the
same version. The dry run also printed the Pages command it would have run:
`bunx wrangler pages deploy <out> --project-name vintagecode-updates --branch main`.

## The license worker is behind this tree too

`bun scripts/check-tls.ts https://vintagecode-license.vintagecode.workers.dev/health` exits **1**:

```
no Strict-Transport-Security header
no X-Content-Type-Options: nosniff
plain http did not redirect (200)
```

`keystore/src/index.ts` sets HSTS and `nosniff` on every JSON answer (`safe`, applied in `json()`), so the **deployed
worker is older than the code**. The plain-http answer is a real gap in the code, and it is closed now: a request over
`http:` gets a **308** to the same address over https, path and query kept (`keystore/test/transport.test.ts`, 5 cases).
Both need `wrangler deploy` in `keystore/` to reach the live worker.

So there are **two stale deploys**, not one: `site/` and the worker. The repository is ahead of production in both places,
and only the clock job said so.

## Why the headers never arrive

`src/script/push.ts` deploys **`site/updates`** to the Pages project `vintagecode-updates`. The landing page is in
**`site/`**, one folder up, and `site/_headers` sits beside it. So:

1. `_headers` is never part of a deploy from this repository.
2. The page at `vintagecode.pages.dev` answers with an **older copy** of `site/index.html` (5,009 bytes against 5,649, and
   a 4,669-byte stylesheet against 5,962), so `site/` was deployed once and not since. It is not another project with
   another source: the title and the `h1` are the same.

The page's own files are correct; nothing in the repository contradicts them. The deploy is what is missing. One command
puts it up:

```
bunx wrangler pages deploy site --project-name vintagecode --branch main
```

That is a deploy of the public site, so it waits for the owner's yes.

**A clock job now says so.** `scripts/check-live.ts` fetches an address and compares it with a file in this tree, by a
short hash of the text with the line endings normalised. `tls.yml` runs it daily against the page and the feed. Measured
today: the feed is **the same** (359 bytes, `e3bae7064f29`), and the page is **different** (5,649 against 5,009), so that
job fails by name until `site/` is deployed. `scripts/check-tls.ts` already fails on the page for both missing headers.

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
