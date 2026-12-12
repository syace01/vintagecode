# Posts

The text to paste when the project is shared, and the limits that must go with it. The card to attach is
`branding/share.png`, made by `bun scripts/make-share.ts` from `branding/share.svg`.

## Three lines for X

```
A free desktop coding agent for Windows: VintageCode.
Bring your own model provider; your code never passes through us.
One free gate, one key, 24 hours. No account.
https://vintagecode.pages.dev
```

## Reddit

Title: `A free desktop coding agent for Windows, no account, bring your own provider`

Body:

```
I built VintageCode: a desktop coding agent on the open-source opencode engine.

- Free. One Work.ink gate mints a key for this machine; no account exists.
- Bring your own provider (OpenCode Go, Console, or any compatible one).
- Projects and keys stay on your machine. The license server sees a device hash and a key.

The limits are real: the Windows installer is the only build, it is not code-signed yet, so
SmartScreen warns, and a key covers 24 hours after one gate, 36 after two, 42 after three.
Free usage is counted per address, so when it runs out the app's reset moves your route.

Installer and source: https://github.com/syace01/vintagecode
```

## The honest limits, for any post

Post these with the text, not after someone asks.

- **Windows only, today.** The macOS and Linux jobs exist but have never run, so no build for them exists.
- **Not code-signed.** SmartScreen warns on the first run. Compare the SHA-256 on the release page.
- **The free hours are per address.** One gate gives 24 hours, a second 36, a third 42. The app adds no more.
  When they run out, the reset moves your route through Cloudflare WARP or Tor.
- **It is a client, not a model.** It ships no model. You pay your provider if that provider charges.
- **Three devices per key.** A fourth device is refused with `E-NO_SEAT`.
- **One platform, one release.** 2.2.8 is the newest build; anything newer is not published.

Do not add a claim that a test cannot back. If a line here turns out to be wrong, fix this file in the same
commit that fixes the code.
