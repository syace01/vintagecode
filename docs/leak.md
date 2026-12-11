# If the signing key leaks

`LICENSE_PRIVATE_KEY` mints a lease for any machine. Anyone who holds it can give away the app for free, and no
check in the app can tell their lease from a real one. Do these six steps in this order.

## 1. Turn the signer off (seconds)

```bash
cd keystore
bunx wrangler secret put KILL_SWITCH      # type: on
```

Every route now answers 503 with `E-DISABLED`. `/health` stays up, so you can see that it took effect. Nothing is
deleted: the next steps look at what happened. (A test pins this: `keystore/test/kill-switch.test.ts`.)

## 2. Make a new pair and put it in the worker (minutes)

```bash
bun run keys        # prints the new public key, the kid and the four secret commands
bunx wrangler secret put LICENSE_PRIVATE_KEY
bunx wrangler secret put LICENSE_PUBLIC_KEY
bunx wrangler secret put LICENSE_KID
bunx wrangler secret put HWID_SALT
```

The leaked key no longer verifies anything the worker signs.

## 3. Ship a build with the new key (hours)

Change `LICENSE_PUBLIC_KEY` and `LICENSE_KID` in `src/packages/desktop/src/renderer/license/config.ts` and ship it.
Set **no** previous key: `LICENSE_PREVIOUS_KEY` must stay empty, or the leaked key stays welcome. Every lease from
before the leak is now refused — that is the cost of a leak, and the gate asks those people to run one gate again.

## 4. See who used it (an hour)

Look at the keys minted since you first suspected the leak:

```bash
cd keystore
bunx wrangler d1 execute vintagecode-license --remote --command "SELECT key, created_at FROM keys ORDER BY created_at DESC LIMIT 50"
```

Remove what you do not recognize, and tell the people who are affected. The seats table holds a hash of each
device id, not the id, so it cannot be used to find anyone.

## 5. Turn the signer back on (minutes)

```bash
bunx wrangler secret put KILL_SWITCH      # type: off
```

Then finish one activation end to end with a real key, and start the app to confirm it opens.

## 6. Rotate what sat beside it, and write it down

New Work.ink key, new `DRY_TOKEN` (see `docs/rotation.md`), and a line in the release notes: what leaked, when you
turned the signer off, the build that carries the new key, and how many keys you removed.
