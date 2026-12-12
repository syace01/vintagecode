# A bad release: how to undo it

A release is bad when it installs and then breaks, or when it cannot install. Both are undone the same way: stop new
installs, and put the last good one back in front of the download button.

## In the first ten minutes

1. **Stop the feed from offering it.** In `site/updates/latest.yml`, set `version` back to the last good one and its
   `sha512` and `path` with it. The app compares versions, so an installed bad build sees an older number and stops
   looking for the newer one.
2. **Point the download at the last good tag.** In `site/updates/_redirects`, change `/download/*` to the good tag.
3. **Publish the two files** (`push.ts` deploys Pages; a `wrangler pages deploy site` does the same by hand).
4. **Mark the bad release as a pre-release** on GitHub, so nobody lands on it: `gh release edit v<bad> --prerelease`.

The window matters: an installed copy checks the feed at start, so step 1 is what stops a second machine from taking the
bad build.

## Then, calmly

5. Write down what broke, in one sentence, in the release notes of the bad tag.
6. Fix it on `main`, build, install it here, and only then tag the next number.
7. Delete the bad asset from the release if it is dangerous, and say so in the notes. Keep the tag: a deleted tag hides
   the history that explains the next bug.

## What cannot be undone

- A build people already installed stays installed until they update. The feed is the only lever, and it is a good one.
- A revoked key cannot be un-revoked; the devices get a new one through the gate.

## Test the rollback once

On a copy of the site folder, with a fake feed: change the version, serve it with `bunx wrangler pages dev site`, and
watch a dev build read it. That is the rehearsal; the real thing is not the place to learn it.
