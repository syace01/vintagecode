# How to take the numbers in section 701–750

Every line there needs a measurement, and none of them can be taken by reading code. This page is the method, so the
numbers can be taken in one sitting and written into `UPGRADES.md` without a search.

## The marks are already in the app

`src/packages/desktop/src/main/lifecycle/marks.ts` records epoch milliseconds at each step of a start: `entry`, `ready`,
`window`, `served`, `bundle`, `onboarding`, `logging`, `crash`, `storage`, `init`, `layers`. The main log carries them in
the `app starting` and `layers ready` lines. So a start is measured from the log, not from a stopwatch.

The benchmark that reads them is `src/packages/desktop/perf/startup.bench.ts`, which uses `@hona/strobe`:

```bash
cd src/packages/desktop
bunx @hona/strobe perf/startup.bench.ts --case warm
```

It launches the installed app, waits for the window, and reports each mark. Run it **three times** and take the middle
number: a first launch on a cold GPU cache is not the number a returning user sees.

## Which line needs which number

| Line | What to take | Where it comes from |
| --- | --- | --- |
| 701 | first window time, 3 runs | `window` − `entry`, and `visible` − `entry` |
| 702 | the same, under 2 s | the number above |
| 703–704 | memory after 10 minutes | Task Manager → Details → the app processes, summed |
| 705–707 | installer size and its contents | `bun scripts/build-report.ts`; unpack with 7-Zip to see inside |
| 723–725 | file scan for a folder of 10,000 files | a generated folder, a stopwatch, and the scan log |
| 726–728 | diff view of a 5,000-line file | open one, and read the log timings |
| 729–734 | start budget | the same marks as 701 |

## What "keep it there" means (line 732)

A number that is measured once and not watched is a number that grows back. After the first measurement, put the count
and the date in a line under 732. A later change that moves it by more than 10 % needs a sentence here saying why.

## Each month (line 750)

Once a month: run the four checks that print a number — `bun scripts/bundle-size.ts`, `bun scripts/check-renderer.ts`,
`bun scripts/build-report.ts` and the start bench above — and write the date beside each number in this file. Pick the
one that moved the wrong way, and cut only that one. A list of numbers nobody reads is not a budget.

## A note on this machine

Measurements taken on a laptop with a warm cache are the best case, not the worst. A slow machine is where a 2-second
start becomes 6. Write the machine beside the number.
