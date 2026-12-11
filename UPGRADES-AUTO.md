# 100 upgrades the agent can do alone

Every line here can be finished and checked by the agent, with no person, no payment, no GUI and no
GitHub Actions. Take the first unchecked line, do it, run its check, tick it with the proof.

Proof rules: a `bun test` line, a curl answer, a deploy size, or a parse check. Never tick a line you
did not check.

The big list stays in `UPGRADES.md`. This file is the one that moves every day.

## 1–20 · Worker answers (proof: a route test or a curl answer)

1. [x] `/v1/status` for a device with no gate answers `{checkpoints:0, hours:0, nextHours:24}`.
   Proof: "a device with no gate starts the ladder at zero" passes (22 worker tests).
2. [x] `/v1/status` with a uid shorter than 6 characters answers 400 `E-BAD_REQUEST`.
   Proof: "a short uid and a long uid are both 400" pins the code too.
3. [x] `/v1/status` with a uid longer than 128 characters answers 400.
   Proof: same test, second case `"a".repeat(129)`.
4. [x] `/v1/claim` with no pending key answers 202 with the ladder.
   Proof: "claim with nothing pending is a 202 with the ladder" pins status 202 and nextHours 24.
5. [x] `/v1/activate` with no key answers 400 `E-BAD_REQUEST`.
   Proof: "activate with a missing or oversized field is 400", first body.
6. [x] `/v1/activate` with no hwid answers 400.
   Proof: same test, second body.
7. [x] `/v1/activate` with a 129-character hwid answers 400.
   Proof: same test, third body.
8. [x] `/v1/key/<KEY>` accepts lower case input.
   Proof: "the key lookup accepts lower case" gets 200 `found:true` for `vc-aaaaa-...`.
9. [x] CORS preflight covers `/version` and `/v1/status` too.
   Proof: the preflight loop now walks nine paths, including both.
10. [ ] `/v1/activate` on a key that expired yesterday answers 403 `E-EXPIRED`.
11. [ ] `/v1/activate` on a key nobody minted answers 404 `E-INVALID_KEY`.
12. [ ] `/v1/activate` twice for one key and one hwid keeps one seat.
13. [ ] A fourth device on one key answers 403 `E-NO_SEATS`.
14. [ ] `/v1/claim` still answers `ready` until `activate` clears the pending key.
15. [ ] `/health` uptime is never NaN and never negative.
16. [ ] `/v1/status` returns `steps` equal to `TIERS`.
17. [ ] A callback with no token answers 400 and mints nothing.
18. [ ] A callback with a 5-character uid answers 400.
19. [ ] The callback page never echoes the token back in its HTML.
20. [ ] Every JSON route answers `content-type: application/json`.

## 21–40 · Gate logic (proof: `bun test` in the desktop package)

21. [x] `remaining()` at exactly 2 h is not low; one second under is low.
   Proof: "the low flag starts just under two hours" pins both sides.
22. [x] `remaining()` clamps a past `exp` to zero hours and zero minutes.
   Proof: "a past lease shows nothing left" expects `{expired:true, hours:0, minutes:0}`.
23. [x] `remaining()` at 3 h shows minutes and no low flag.
   Proof: "splits 23 h 41 m into hours and minutes" expects `low:false` with minutes.
24. [x] `normalizeKey()` returns a well-shaped key byte for byte.
   Proof: "keeps a clean key as it is".
25. [x] `normalizeKey()` turns en dash, em dash and minus into one dash.
   Proof: "accepts the long dash from a document" feeds all three shapes.
26. [x] `normalizeKey()` collapses two dashes and trims the edges.
   Proof: "collapses repeated dashes and trims the ends".
27. [x] `normalizeKey()` upper-cases a lower-case paste.
   Proof: "fixes lower case".
28. [x] `remaining()` treats `exp = 0` as expired.
   Proof: new case "an exp of zero is expired" expects `{expired:true, low:false, hours:0, minutes:0}`.
29. [ ] The verifier rejects a lease with `v: 2`.
30. [ ] The verifier rejects a payload that is valid base64 but not JSON.
31. [ ] The verifier rejects a signature of the wrong length.
32. [ ] The verifier rejects a string `exp`.
33. [ ] The verifier rejects a lease whose `kid` is empty.
34. [ ] The verifier reports `unsupported` for a public key that is not base64.
35. [ ] `LICENSE_URL` never ends with a slash.
36. [ ] `GATE_START()` percent-encodes its uid.
37. [ ] `CLAIM_URL()` and `STATUS_URL()` agree on the uid they send.
38. [ ] `LICENSE_KID` is the id the worker printed at `/health`.
39. [ ] `CLAIM_POLL_MS` is at least 1 s and at most 10 s.
40. [ ] `CLAIM_TIMEOUT_MS` is longer than the poll and under 30 minutes.

## 41–60 · Reset pipeline (proof: PowerShell parse check or a unit test)

41. [ ] A repo script generates the reset script and fails on a parse error.
42. [ ] The parse check runs in the watcher.
43. [ ] The reset never prints a key, a token or a path with a user name.
44. [ ] The reset script contains no `curl` and no `Invoke-WebRequest` without a timeout.
45. [ ] Every `Start-Sleep` in the reset is under 15 seconds.
46. [ ] The reset writes one log line per step, and the log stays under 200 lines.
47. [ ] The lock file is removed on exit 0, 1 and 3.
48. [ ] The report file is written on success and on failure.
49. [ ] A missing restart executable does not stop the summary from printing.
50. [ ] The tor download goes to the temp folder, never to Program Files.
51. [ ] The tor download is skipped when a tor binary already exists.
52. [ ] The WARP installer path is only used when the client is missing.
53. [ ] A failed WARP connect prints one clear line, not a stack trace.
54. [ ] The route file is deleted when the run fails.
55. [ ] The summary always names the total seconds.
56. [ ] The reset starts the app even when every route failed.
57. [ ] The reset keeps the old exit list to 20 entries at most.
58. [ ] The exit cache expires after one hour.
59. [ ] The script has no hard-coded user path.
60. [ ] The generated script is under 60 KB.

## 61–80 · Site, feed and downloads (proof: curl answer)

61. [ ] The site answers 200 on `/`.
62. [ ] The download link on the site points at the current release.
63. [ ] `latest.yml` on the feed host has the same version as the release.
64. [ ] `latest.yml` sha512 matches the file its URL returns.
65. [ ] The installer URL on the feed host redirects with 302.
66. [ ] A range request on the installer answers 206.
67. [ ] The installer file starts with `MZ`.
68. [ ] The license `/health` answers `db: "up"`.
69. [ ] The About text names the public key id.
70. [ ] The site names the platform that is ready and the ones that are not.
71. [ ] The site has no broken internal link.
72. [ ] `_redirects` maps every asset name in `latest.yml`.
73. [ ] The feed host serves `latest.yml` with `application/yaml` or plain text.
74. [ ] The site page has a title and a description.
75. [ ] The site works without JavaScript for the download link.
76. [ ] The release page lists installers for the platforms that exist.
77. [ ] The site states that no account is needed.
78. [ ] The site states that the key is free.
79. [ ] The site names the Windows requirement.
80. [ ] The feed files have no trailing whitespace.

## 81–100 · Repo and ops (proof: a command answer)

81. [ ] `bun run typecheck` passes.
82. [ ] Every package test passes.
83. [ ] The worker tests run in the watcher round.
84. [ ] No secret value is tracked by git.
85. [ ] No `.env` or `.dev.vars` file is tracked.
86. [ ] The watcher fails after three bad rounds in a row.
87. [ ] The watcher log rotates and keeps the last 20 files.
88. [ ] `TASKS.md` names the current work and nothing stale.
89. [ ] `MISSION.md` goals match what is open.
90. [ ] A commit message names the area and why.
91. [ ] The repo has no file over 2 MB except build output.
92. [ ] `bun.lock` is up to date with `package.json`.
93. [ ] The reset tests run with one command in `TASKS.md`.
94. [ ] The worker deploy prints the upload size.
95. [ ] The worker bundle stays under 200 KB.
96. [ ] The lockfile has no duplicate package versions.
97. [ ] The scripts folder has no unused file.
98. [ ] `UPGRADES.md` and this file agree on what is done.
99. [ ] The daily list has 100 lines or fewer open.
100. [ ] The watcher log shows a full pass after the last commit.
