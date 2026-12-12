# Cloudflare: what this project uses, and every setting

One worker, one database, and — as of 2026-12-12 — **two** Pages projects, not one. A short list is a list you can read at
a glance, and a project you forget you own is a project that bills you later.

`docs/live.md` has the evidence: this repository deploys only the feed (`site/updates`) to `vintagecode-updates`, and the
landing page at `vintagecode.pages.dev` is served by a second project that nothing in this tree deploys. Until those are one
project, `site/_headers` (CSP, HSTS) never reaches a browser.

## The three things

| Thing | Name | Where it is declared |
| --- | --- | --- |
| Worker | from `keystore/wrangler.jsonc` (`name`) | `keystore/wrangler.jsonc` |
| D1 database | `vintagecode-license`, id in `database_id` | `keystore/wrangler.jsonc` |
| Pages project | `vintagecode-updates` (feed only) | `PROJECT` in `src/script/push.ts` |
| Pages project | `vintagecode` (the landing page) | `site/`, deployed by hand; it has not been deployed since the page changed |

The worker name and the database id live in **one file** — `keystore/wrangler.jsonc` — so they cannot disagree between a
deploy and a script.

## Settings changed away from the default

Each line names the setting, the value, and why. Add a line here when you change one; that is what this page is for.

- **Compatibility date** — set in `wrangler.jsonc`, and moved forward on purpose, not by accident.
- **Secrets** — nine, all set with `wrangler secret put`: `LICENSE_PRIVATE_KEY`, `LICENSE_PUBLIC_KEY`, `LICENSE_KID`,
  `PUBLIC_BASE_URL`, `WORKINK_API_KEY`, `WORKINK_LINK_ID`, `HWID_SALT`, `ADMIN_TOKEN`, `APP_ORIGIN`. The optional ones are
  listed in `keystore/README.md`.
- **D1 binding** — `DB`, in `wrangler.jsonc`. A missing binding is a 503 on `/health` with `db: down`.
- **Routes** — the worker answers on its own host; the Pages project holds the site and the update feed.
- **Pages redirects** — `site/updates/_redirects` points the download at the current tag. Changing a tag means changing
  this file.
- **Pages headers** — `site/_headers` sets CSP and HSTS.

## What happens at the free limit

The Workers free plan allows 100,000 requests a day and D1 allows 5 million rows read a day. Past that, requests fail
until the limit resets at 00:00 UTC; they are not billed, they are refused. The app shows the licence screen and a
sentence, so a person is not left with a spinner.

If this ever becomes common, the fix is the paid plan, not a code change.

## A schema change, in order

1. `bunx wrangler d1 export vintagecode-license --remote --output backup-<date>.sql` — a backup first, always.
2. Edit `keystore/schema.sql` so a fresh database and a live one end up the same shape.
3. Run the change on a scratch database: `bunx wrangler d1 execute vintagecode-license-scratch --local --file schema.sql`,
   then the worker's tests.
4. Apply it to the live one, one statement at a time, and read the output: `--remote --command "ALTER TABLE …"`.
5. Check `/health` says `db: up`, then one activation on a real device.
6. Write the change and its date here, under **Settings changed**.

A column that is dropped is gone; a column that is added needs a default. There is no second chance between the two.

## The monthly look

Once a month: open the Cloudflare billing page, write the amount in `docs/weekly.md` under **Cost**, and check that the
project list is still the three in the table above. Delete a project nobody uses before it is six months old.
