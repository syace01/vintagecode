# Support

The ten questions people ask, and a table that turns a symptom into a fix. Every answer is under 60 words.

## 1. My key is used up — what now?

A key lasts 24 hours from the gate. Run one more gate to raise it to 36 hours, then 42 hours on the next. After that, the
free allowance is what the provider gives you; VintageCode does not add more.

## 2. How many devices can use one key?

Three. The fourth device is refused with **E-NO_SEAT**, and you can drop one seat to free a slot. Twelve months from the
gate, then another gate renews it.

## 3. Why does it need a gate?

The gate pays for the license server. That is why there is no price, no plan and no upgrade screen. Nothing about your
code or your projects goes through it.

## 4. Is it safe?

Projects, provider keys and sessions stay on your machine. The license server sees a device hash and the key. The app does
not upload your code, and crash reports are not sent anywhere.

## 5. Where are my files?

In your own folders, where you opened them. Settings, logs and the saved key are in `%APPDATA%` under the app's own
folder. **Help → Open log** shows the current log.

## 6. How do I uninstall it?

**Settings → Apps → VintageCode → Uninstall.** The app and its shortcuts go, and so does the background service. Your
data folder stays; delete it by hand if you want a clean slate.

## 7. The app will not open

Open Task Manager and end every VintageCode process, then start it again. If it still does not open, send the newest
`main.log` — the path is in the table below.

## 8. The key says "device"

The app thinks this is a fourth device. Drop a seat on the license screen, or use one of the three devices already
registered. A reinstalled Windows looks like a new device.

## 9. Does it work offline?

With a local model, yes: the app needs no network except the licence check, and that one keeps a cached lease. Your
projects and settings never need a connection at all.

## 10. Why is the installer about 250 MB?

It carries everything in one file: the Electron runtime, the opencode engine and their dependencies. There is no second
download on a first start, and nothing to install beside it.

## The awkward questions

**Will you sell my data?** No. There is nothing to sell: no account, no profile, no analytics. The key server holds a
hashed device id and a key, and `PRIVACY.md` lists every call the app makes.

**Why not free with no gate?** The license server costs money every month. The gate pays for it, which is why there is no
price and no plan. The honest cost is your time: one gate, about a minute, once per day of free use.

**Why does the wait get longer?** The first key is 24 hours, the second 36, the third 42. The ladder is there so a person
who uses the app every day contributes more than someone who tries it once.

## Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `E-DEVICE` on the license screen | A fourth device, or Windows was reinstalled | Drop a seat on the license screen, or use another device |
| `E-EXPIRED` after a day | The 24-hour key ran out | Run one gate; the next key lasts 36 hours |
| `E-DISABLED` on every request | The kill switch is on (503) | Wait; check `https://<worker>/health` before writing a bug report |
| The gate opens but nothing happens | The gate was not finished, or the callback did not arrive | Finish the gate, then press **Check again** |
| SmartScreen says "Windows protected your PC" | The installer is not code-signed | **More info → Run anyway**, after comparing the SHA-256 on the release page |
| Updates never arrive | The app is offline, or it is a dev build | Open the About screen: a dev build never updates itself |
| The reset button spins forever | WARP and Tor both refused | Stop it, then start the app on the direct route |
| The window is blank | The renderer did not load | Close it, open it once more, then send `main.log` |

## Known issues (updated 2026-12-11)

- **The installer is not code-signed** (2026-12-10). SmartScreen warns on first run. The fix is a certificate, which costs
  money every year.
- **macOS and Linux builds are not published** (2026-12-10). The jobs exist in the release workflow, behind a variable.
- **The release workflow has not run since the version sync** (2026-12-11). Until it does, the local `push.bat` is the
  path that has worked.
- **No automated accessibility scan** (2026-12-11). The page is checked as a file; a browser scan has not run.

## What is planned, short and honest

1. A signed installer, when a certificate is worth its price.
2. The first real workflow release, watched from start to finish.
3. The measurements in `docs/perf.md`, then one cut from them.
4. A second machine and a second person, for the checks that need one.

Nothing else is promised. A list longer than this is a list nobody keeps.

## Check the download in three lines

1. On the release page, open `SHA256SUMS-Windows.txt` and copy the line for the file you downloaded.
2. In a terminal: `certutil -hashfile "%USERPROFILE%\Downloads\vintagecode-desktop-win-x64.exe" SHA256`.
3. The two strings must be the same. A different one is a different file: delete it and download again.

## Where the log is

```
%APPDATA%\<app folder>\logs\<run>\main.log
```

`<app folder>` is the product name, and `<run>` is the start time of that run. **Help → Open log** opens the current one.
A debug bundle with every log and the crash dumps: **Help → Export debug logs**.
