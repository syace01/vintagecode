# Rotating the signing key or the Work.ink key

1. **Signing key:** run `cd keystore && bun run keys`, then `wrangler secret put` the four values it prints, then
   change `LICENSE_PUBLIC_KEY` and `LICENSE_KID` in `src/packages/desktop/src/renderer/license/config.ts` in the same
   commit — leases signed with the old key stop verifying, so ship the build first and rotate after it is out.
2. **Work.ink key:** make a new key in the Work.ink dashboard, run `wrangler secret put WORKINK_KEY` in `keystore`,
   check one gate end to end, then delete the old key in the dashboard.
3. Write down what you rotated, the date and the build that carries it, in the release notes.
