# Roadmap, six items

What is being worked on, in the order it will be done. Nothing here is a promise with a date; an item leaves the list when
it ships, and the list is rewritten once a month.

1. **The landing page and its headers on one deploy.** Today the page is served by a Pages project this repository does
   not deploy, so its CSP and HSTS never arrive (`docs/live.md`). One project or two deploys; the owner picks.
2. **A real workflow release, watched end to end.** The workflow has not run since the version sync. Until it has, the
   local `push.bat` is the only path anyone has seen work.
3. **A signed installer.** Not a build change: a certificate, which costs money every year, and the owner's decision.
4. **macOS and Linux published.** The jobs exist behind `BUILD_OTHER`; nobody has watched one succeed.
5. **Idle memory under 400 MB.** Measured today at **540 MB** across five processes. The first window is already **78 ms**
   and the installer **211.5 MB**, so this is the one number still over its line.
6. **A second machine and a second person.** For the install, uninstall, Narrator and zoom checks that one machine cannot
   answer.

## How this list stays honest

- An item is one sentence with a number or a named check in it, or it is not an item.
- Six items, no more. A seventh waits for one to ship.
- The month's review is in `docs/weekly.md`. If nothing here moved in a month, the list is wrong, not the month.
