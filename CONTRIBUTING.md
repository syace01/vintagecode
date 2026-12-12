# Contributing

Short version: change one thing, prove it, say why in the commit.

1. One change per commit. The commit message says **why**, not what the diff shows.
2. Run the checks for the part you touched before you push; `bun scripts/install-hooks.ts` runs the typecheck for you.
3. A ticked line in `UPGRADES.md` carries a proof next to it: a command and its result, or a file and its line.
4. Do not print secrets. They stay in `keystore/.dev.vars` and in Cloudflare secrets.
5. Do not deploy or publish from a branch. `main` is what ships.
6. Write user-facing text in plain English: short sentences, common words, active voice.
7. A UI change you have not seen is not verified. Say so, and ask someone with the app open.
8. New work goes in `UPGRADES.md` as a line, not in a message that gets lost.
9. A claim in a doc is a number or a named check. "Faster" with no measurement is not a claim, it is a wish.
10. No ads inside the app, ever, and the gate is the only door to a key. A second door (a sale, a trial without a gate)
    is a product decision and a change to this rule, not a patch.

## The checks

This is what `checks.yml` runs on every push, in one block, so a push that passes here passes there:

```bash
cd src && bun install --frozen-lockfile
bun scripts/check-privacy.ts        # PRIVACY.md against the files
bun scripts/check-docs.ts           # short docs, live links, both indexes complete
bun scripts/check-a11y.ts           # the landing page, as a file
bun scripts/check-css.ts            # dead rules and the size budget
bun scripts/check-assets.ts         # the three icons a release needs
bun scripts/version.ts              # one version in every manifest
bun scripts/check-toolchain.ts      # the pinned versions
bun scripts/check-secrets.ts        # no key shape in a tracked file
bun scripts/check-user-strings.ts   # no user text outside the dictionary
bun scripts/check-path-safety.ts    # a path with a space and an accent
bun test ./scripts
cd src/packages/desktop && bun run typecheck
cd keystore && bun install --frozen-lockfile && bun test
cd src/packages/app && bun run test # a plain `bun test` there needs the built preload
```

A failing check is fixed, not skipped. `scripts/README.md` says what each script answers and where it is wired; the rest
run on a clock or during a release (`docs/release.md`).

One test in the desktop suite needs PowerShell 7 (`pwsh`) to compile the installer script, and a machine with only Windows
PowerShell 5.1 cannot run it: `script/windows-installer.test.ts` fails with `Executable not found in $PATH: "pwsh"`. That
is a missing tool, not a broken test.

## Where to read first

`docs/index.md` is the map. `docs/architecture.md` is one page of how the parts fit.

Nothing here is behind a sign-in, and no contribution needs an account.

By contributing you agree to keep the project's own licence and to be decent to other people in issues and pull
requests. **Note:** there is no `LICENSE` file in the tree yet, so the project's own terms are not settled; the engine it
builds on is MIT. Do not add a licence without the owner's decision.
