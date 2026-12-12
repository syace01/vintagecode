# What each script answers

One line each, so a check can be found without reading 28 headers. **Runs in** is where it is wired: `checks.yml` on every
push, `release.yml` on a release, `tls.yml` on a daily clock, `watch` in `autonomy/watch.sh`, or `hand`.

| script | answers | runs in |
| --- | --- | --- |
| `build-report.ts` | version, commit, toolchain and download size, for the release notes | `release.yml` |
| `bundle-size.ts` | has the renderer grown past the baseline | `release.yml` |
| `check-a11y.ts` | structure, contrast, motion and hit targets of the landing page | `checks.yml` |
| `check-assets.ts` | are all three icons a release needs here | `checks.yml` |
| `check-clean.ts` | is the tree clean | hand |
| `check-css.ts` | is every class in the stylesheet used, and is it small | `checks.yml` |
| `check-disk.ts` | is there room for a build | `release.yml` |
| `check-docs.ts` | is every doc short, every link alive, and every doc in the index | `checks.yml` |
| `check-installer.ts` | product name, version, size, the feed it asks, and that the engine answers | hand |
| `check-keybinds.ts` | does a shortcut collide with another | hand |
| `check-live.ts` | is the deployed file the file in this tree | `tls.yml`, `watch` |
| `check-path-safety.ts` | does a child process survive a path with a space and an accent | `checks.yml` |
| `check-privacy.ts` | do the promises in `PRIVACY.md` hold against the files | `checks.yml` |
| `check-release.ts` | does the tag hold the three assets, and does the feed's name resolve | `tls.yml`, `watch` |
| `check-renderer.ts` | is the renderer bundled, minified, and free of a source map | `release.yml` |
| `check-reset.ts` | is the generated usage-reset script sound | `watch` |
| `check-secrets.ts` | is there a key shape in a tracked file, or in the packed app | `checks.yml`, `secrets.yml` |
| `check-served-key.ts` | is the key the worker serves the key the app pins | hand |
| `check-tls.ts` | certificate, TLS version, HSTS, policy, and the plain-http redirect | `tls.yml` |
| `check-toolchain.ts` | are the installed versions the pinned ones | `checks.yml` |
| `check-user-strings.ts` | is a user string written straight into a screen | `checks.yml` |
| `clean.ts` | remove what a build leaves behind | `release.yml` |
| `install-hooks.ts` | install the optional pre-push typecheck | hand |
| `make-share.ts` | renders `site/share.png`, the 1200×630 card a social post attaches, from `share.svg` | hand |
| `release-sums.ts` | write the checksum file for a release | `release.yml` |
| `profile-idle.ps1` | what each process holds while the app sits idle, in Task Manager's own column | hand |
| `secrets-patterns.ts` | the shapes a secret takes, shared by both secret scans | module |
| `version.ts` | is the version the same in every manifest | `checks.yml` |
| `weekly-numbers.ts` | the download count for the weekly note | hand |

Eleven of these have no test under their own name: `check-assets`, `check-disk`, `check-docs`, `check-keybinds`,
`check-path-safety`, `check-reset`, `check-served-key`, `check-toolchain`, `clean`, `make-share` and
`secrets-patterns`. Some are covered by
another file (`scripts/docs.test.ts` tests `check-docs.ts`); the rest are one-line answers that a person reads.
