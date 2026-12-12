# Roadmap, six items

What is being worked on, in the order it will be done. Nothing here is a promise with a date; an item leaves the list when
it ships, and the list is rewritten once a month.

1. **`site/` deployed once.** It has not been deployed since the page changed, so the CSP and HSTS in `site/_headers`, the
   skip link and the "Your data" section are all in git and **none of them is live** (measured: 5,009 bytes served, 5,649
   here — `docs/live.md`). One command puts all of it up:
   `bunx wrangler pages deploy site --project-name vintagecode --branch main`. It needs the owner's yes.
2. **A real workflow release, watched end to end.** Five fixes are in the workflow and **not one has run**: the bundled CLI
   step, `--deploy`, the write-back commit, the typecheck and key store tests in `checks.yml`, and the secrets guard. Until
   a release runs, the local `push.bat` is the only path anyone has seen work.
3. **A signed installer.** Not a build change: a certificate, which costs money every year, and the owner's decision.
4. **macOS and Linux published.** The jobs exist behind `BUILD_OTHER`; nobody has watched one succeed.
5. **The next release, one version, end to end.** Make a release whose version matches this tree, so the uploaded asset can
   be compared with the local file (line 209), and watch it install and update. The workflow path has still not run once.
6. **A second machine and a second person.** For the install, uninstall, Narrator and zoom checks that one machine cannot
   answer.

## How this list stays honest

- An item is one sentence with a number or a named check in it, or it is not an item.
- Six items, no more. A seventh waits for one to ship.
- The month's review is in `docs/weekly.md`. If nothing here moved in a month, the list is wrong, not the month.
