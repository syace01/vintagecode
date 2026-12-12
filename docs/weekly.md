# The weekly note, six lines

Once a week, twenty minutes, these six lines. A number you did not write down did not happen.

```
Week of YYYY-MM-DD
Keys issued     :        (Work.ink dashboard, this week)
Leases active   :        (worker: /v1/key counts, or the D1 query below)
Seats used      :        (devices rows, divided by keys)
Downloads       :        (GitHub release asset count, this week minus last)
Cost            :        (Cloudflare, Work.ink payout, anything else)
One thing fixed :        (a sentence, with the issue number)
```

## Where each number comes from

- **Keys issued** — the Work.ink dashboard, or `wrangler tail` lines for `/v1/gate/workink/callback`.
- **Leases active** — `SELECT COUNT(*) FROM keys WHERE expires_at > <now>` against D1, read only.
- **Seats used** — `SELECT COUNT(*) FROM devices`. Three per key is the limit.
- **Downloads** — `bun scripts/weekly-numbers.ts` prints the count on the newest release, with the tag it came from
  and the asset names. Write the week before beside it, because the API gives a running total and not a weekly one.
- **Cost** — the Cloudflare billing page, and the Work.ink payout page.

Read-only queries only. A number that needs a write is not a measurement.

## The funnel, one row a week

One row per week, newest at the top. This is the table a page change or a price is argued from.

| Week | Downloads | New keys | Seats | Keys per 100 downloads |
| --- | --- | --- | --- | --- |
| 2026-12-07 | 43 | 2 | 4 | 4.7 |

- **Downloads** — `bun scripts/weekly-numbers.ts` prints the total on the newest release. The API gives a running
  total, so a week is this week's figure minus last week's. The first row is the running total on v2.2.8, read on
  2026-12-12, so it covers more than one week.
- **New keys** — `bun run weekly` in `keystore/`, the row for that Monday.
- **Seats** — `SELECT COUNT(*) FROM devices` against the live D1, read only.
- **Keys per 100 downloads** — keys ÷ downloads × 100. A week under 10 is a week to read the gate screen before
  anything else.

Rows start on 2026-12-12; the weeks before that were not written down, and a number guessed now is worth nothing.

## The maths, without invented numbers

The two numbers a price decision needs, as formulas. Fill them with what the dashboard says; do not guess.

```
cost per key       = (Cloudflare this month + Work.ink payout this month) / keys issued this month
income per 1,000 d = (paid skips this month / downloads this month) * 1000 * price of one skip
gate wait          = seconds from pressing the button to the key arriving (measured, not remembered)
```

Until the first month has both columns, anything said about money is a guess, and this page says so.

## The repo review, in the same twenty minutes

1. `git log --oneline -20` — is every message a reason, not a list of files?
2. `bun test ./scripts` and `cd keystore && bun test` — green?
3. `git status` — no stray folder, no file that should have been ignored.
4. Open issues — is any older than a week with no answer?
5. The one thing that needs a person: write it here, and do it first next week.

## The daily line

One sentence a day, under the week: what changed, and what is waiting for a person. Tomorrow starts with the waiting item,
not with a search for something to do.
