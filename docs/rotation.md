# Rotating the signing key or the Work.ink key

## The signing key, in order (four steps, no user loses a day)

1. **Make the new pair:** `cd keystore && bun run keys`. It prints the public key, the kid and the four
   `wrangler secret put` commands. Do not put them into the worker yet.
2. **Ship build A**, which accepts both keys: set `VITE_VINTAGECODE_LICENSE_KEY` / `VITE_VINTAGECODE_LICENSE_KID`
   to the new pair and `VITE_VINTAGECODE_LICENSE_KEY_PREVIOUS` / `VITE_VINTAGECODE_LICENSE_KID_PREVIOUS` to the pair
   in use today. A lease that names the old kid still opens. Wait until build A is out and installed.
3. **Switch the worker:** run the four `wrangler secret put` commands. New leases carry the new kid.
4. **Ship build B** without the previous pair, at least 48 hours later: every lease from the old key has ended by
   then. Clear both `..._PREVIOUS` values, and delete the old private key from wherever it was kept.

If something is wrong at step 3, put the old four secrets back: build A accepts both, so nobody notices.

## The Work.ink key (three steps)

1. Make a new key in the Work.ink dashboard.
2. Run `wrangler secret put WORKINK_API_KEY` in `keystore`, then finish one gate end to end with a test device.
3. Delete the old key in the dashboard.

## Both

Write down what you rotated, the date and the build that carries it, in the release notes.
