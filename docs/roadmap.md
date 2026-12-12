# Roadmap, six items

What is being worked on, in the order it will be done. Nothing here is a promise with a date; an item leaves the list when
it ships, and the list is rewritten once a month.

1. **A real workflow release, watched end to end.** The workflow has not run since the version sync. Until it has, the
   local `push.bat` is the only path anyone has seen work.
2. **The installer under 250 MB.** It is 252.6 MB today. The locale cut is in the config and unbuilt; the next build says
   whether it was enough.
3. **The first numbers in `docs/perf.md`.** Start time, memory, and one cut chosen from them.
4. **A signed installer.** Not a build change: a certificate, which costs money every year, and the owner's decision.
5. **macOS and Linux published.** The jobs exist behind `BUILD_OTHER`; nobody has watched one succeed.
6. **A second machine and a second person.** For the install, uninstall, Narrator and zoom checks that one machine cannot
   answer.

## How this list stays honest

- An item is one sentence with a number or a named check in it, or it is not an item.
- Six items, no more. A seventh waits for one to ship.
- The month's review is in `docs/weekly.md`. If nothing here moved in a month, the list is wrong, not the month.
