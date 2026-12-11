# Recovery guide for support

One page. Find the symptom, then follow the steps. Ask for the log export before you change anything.

## First: get the logs

1. The app writes its logs to `%APPDATA%\ai.vintagecode.desktop\logs\<run>\` on Windows
   (`~/Library/Application Support/ai.vintagecode.desktop/logs/<run>/` on macOS).
2. `main.log` holds the app's own lines; `renderer.log` holds the window's console.
3. The first four lines of `main.log` are the health lines: build, system and the two folders.
4. On the error screen press **Export logs**. The zip goes to the Downloads folder and opens in the file manager.
   It holds this run's logs and a manifest. A pasted key is not in it.

## The screen says it cannot start

| What the card says | Code | Do this |
| --- | --- | --- |
| "The clock on this computer is wrong" | `E-CLOCK` | Set the date and time, then press again. |
| "That key is already active on another device" | `E-NO_SEATS` | Deactivate the key on the other device, or issue a new key. |
| "That key has expired" | `E-EXPIRED` | Issue a new key. |
| "That key was revoked" | `E-REVOKED` | Issue a new key. |
| "Could not reach the key server" | `E-NETWORK` | Check the connection. The app needs the network only to get a key. |
| "You are offline" | `E-OFFLINE` | Connect to the internet, then press again. The card fixes itself when the network returns. |
| "The server returned a lease this build cannot verify" | `E-SIGNATURE` | The build and the key server disagree. Send the version to the team. |

The code is also in the log line for that attempt, so a screenshot is not needed.

## A key was already accepted, but the app still asks for one

1. Read the hours left in the status bar. A lease lasts 24 hours and works with no network.
2. If the status bar says the key is done, the lease ran out: the app needs the network to renew it.
3. If the lease file was cut short (a full disk, a killed process), the app refuses it and asks again. That is
   expected: paste the key, or get a free key again.

## The window is blank or gone

1. A crashed window reloads itself once. A second crash inside a minute opens a dialog with **Relaunch**.
2. The dialog can export the logs before the relaunch. Use it.
3. A window that never finishes loading takes the same path after 20 seconds.

## A plugin stops the app from opening

Safe mode starts the app with no plugins: run it once with `--safe-mode` (or set `VINTAGECODE_SAFE_MODE=1`), turn the
plugin off, then start it normally. The log line `safe mode: no plugin will start` says the flag took effect.

## Start over on one machine

1. Close the app.
2. Start it once with `--gate-reset`. This removes the stored key, the pending gate note and the last check time.
   The device name and the device id stay, because they belong to the machine.
3. Open the app again and paste the key.

## Settings that will not save

1. The app says "The disk is full" when the storage refused a write. Free some space, then edit again.
2. Any other refusal shows one general line. Ask for the export: the log line for the failure says which write
   failed.
3. The app keeps running with the unsaved change in memory. A restart loses it.

## What to ask for

- The export zip.
- The four health lines, or the export.
- The code on the card.
- What the person did just before the screen appeared.
