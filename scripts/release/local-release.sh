#!/usr/bin/env bash
# Build and publish one VintageCode Windows release without GitHub Actions.
#
#   bash scripts/release/local-release.sh 2.2.9
#   bash scripts/release/local-release.sh 2.2.9 --dry-run
#   bash scripts/release/local-release.sh 2.2.9 --skip-build
#
# Steps: build the installer, create the release if the tag has none, upload the
# installer, the .blockmap and latest.yml, write the tag into site/updates, deploy
# both Cloudflare Pages projects, then check the three public URLs.
#
# The GitHub token comes from `git credential fill`. It is never printed.
set -u

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OWNER="syace01"
PROJECT="vintagecode"
API="https://api.github.com/repos/$OWNER/$PROJECT"
# The same base push.ts uploads, so the generator below names an asset that exists.
ASSET_BASE="vintagecode-desktop-win-x64"
DESKTOP="$ROOT/src/packages/desktop"
DIST="$DESKTOP/dist"
SITE_UPDATES="$ROOT/site/updates"

VERSION=""
DRY=0
SKIP_BUILD=0

for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY=1 ;;
    --skip-build) SKIP_BUILD=1 ;;
    -h | --help)
      sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    -*)
      echo "unknown flag: $arg" >&2
      exit 2
      ;;
    *) VERSION="$arg" ;;
  esac
done

say() { printf '%s\n' "$*"; }
step() { printf '\n== %s\n' "$*"; }
die() {
  printf 'STOP: %s\n' "$*" >&2
  exit 1
}

[ -n "$VERSION" ] || die "give a version, for example 2.2.9"
case "$VERSION" in
  [0-9]*.[0-9]*.[0-9]*) ;;
  *) die "bad version: $VERSION (want x.y.z)" ;;
esac
printf '%s' "$VERSION" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' || die "bad version: $VERSION (want x.y.z)"

TAG="v$VERSION"
# Same name push.ts gives the asset, so the generator's redirect and the upload agree.
ASSET="$ASSET_BASE-$VERSION.exe"
INSTALLER="$DIST/vintagecode-desktop-win-x64.exe"
BLOCKMAP="$INSTALLER.blockmap"
MANIFEST="$DIST/latest.yml"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if [ "$DRY" = 1 ]; then
  say "DRY RUN: this prints the steps and changes nothing."
fi

# ---------------------------------------------------------------- 1. the token
step "1. GitHub token"
TOKEN=""
if [ "$DRY" = 1 ]; then
  # Not looked up at all. `git credential fill` reaches for the configured helper, and on Windows
  # that helper opens a prompt: a dry run from a script hung here forever with no output.
  say "  skipped in a dry run; a real run reads it from git credential"
else
  # GIT_TERMINAL_PROMPT=0 turns a missing credential into an error instead of a blocking prompt.
  TOKEN="$(GIT_TERMINAL_PROMPT=0 printf 'protocol=https\nhost=github.com\n\n' | GIT_TERMINAL_PROMPT=0 git credential fill 2>/dev/null | sed -n 's/^password=//p')"
  if [ -n "$TOKEN" ]; then
    say "  token found for $OWNER (not printed)"
  else
    die "no GitHub token in git credential; run: git credential fill"
  fi
fi

# ------------------------------------------------------------------ 2. the build
step "2. Build the Windows installer $VERSION"
if [ "$SKIP_BUILD" = 1 ]; then
  say "  skipped by --skip-build"
elif [ "$DRY" = 1 ]; then
  say "  would run: cd $DESKTOP && bun run script/sync-workspace.ts"
  say "  would run: cd $DESKTOP && OPENCODE_CHANNEL=prod OPENCODE_VERSION=$VERSION bun run build"
  say "  would run: OPENCODE_CHANNEL=prod OPENCODE_VERSION=$VERSION bunx electron-builder \\"
  say "             --win --x64 --publish never --config electron-builder.config.ts"
else
  # The hoisted @opencode packages are real folders on this checkout, not links, so a source edit
  # reaches electron-vite only after this copy. push.ts does the same before its build; without it
  # the installer ships code from an older tree. The sync uses robocopy, so this lane builds on
  # Windows; any other host stops here instead of shipping code from an older tree.
  ( cd "$DESKTOP" && bun run script/sync-workspace.ts ) || die "workspace sync failed"
  # OPENCODE_CHANNEL is what names the app, its icons, its appId and its userData folder. Without
  # it the build falls back to the dev identity while the installer stays prod, so the packaged
  # app gets ai.vintagecode.desktop.dev and a userData folder the installer never installs into.
  ( cd "$DESKTOP" && OPENCODE_CHANNEL=prod OPENCODE_VERSION="$VERSION" bun run build ) || die "renderer build failed"
  (
    cd "$DESKTOP" &&
      OPENCODE_CHANNEL=prod OPENCODE_VERSION="$VERSION" \
        bunx electron-builder --win --x64 --publish never --config electron-builder.config.ts
  ) || die "installer build failed"
fi

if [ "$DRY" = 0 ]; then
  [ -f "$INSTALLER" ] || die "installer missing: $INSTALLER"
  [ -f "$MANIFEST" ] || die "latest.yml missing: $MANIFEST"
  in_manifest="$(sed -n 's/^version: *//p' "$MANIFEST" | head -1)"
  [ "$in_manifest" = "$VERSION" ] || die "latest.yml says $in_manifest, not $VERSION"
  say "  installer: $(stat -c %s "$INSTALLER") bytes"
  say "  latest.yml version: $in_manifest"
else
  say "  would check that latest.yml says $VERSION"
fi

# ---------------------------------------------------------------- 3. the release
step "3. Release $TAG"
UPLOAD_URL=""
if [ "$DRY" = 1 ]; then
  say "  would look up $TAG and create it if missing"
else
  code="$(curl -s -o "$TMP/rel.json" -w '%{http_code}' \
    -H "Authorization: token $TOKEN" -H 'Accept: application/vnd.github+json' \
    "$API/releases/tags/$TAG")"

  if [ "$code" = "200" ]; then
    say "  release exists"
  else
    say "  not found ($code), creating it"
    body="{\"tag_name\":\"$TAG\",\"name\":\"VintageCode $VERSION\",\"draft\":false,\"prerelease\":false,\"body\":\"Windows x64 installer for $VERSION.\"}"
    code="$(curl -s -o "$TMP/rel.json" -w '%{http_code}' \
      -X POST -H "Authorization: token $TOKEN" -H 'Accept: application/vnd.github+json' \
      -d "$body" "$API/releases")"
    [ "$code" = "201" ] || {
      head -c 400 "$TMP/rel.json"
      die "could not create the release ($code)"
    }
    say "  created"
  fi

  UPLOAD_URL="$(sed -n 's/.*"upload_url": *"\([^"]*\)".*/\1/p' "$TMP/rel.json" | head -1)"
  UPLOAD_URL="${UPLOAD_URL%\{*}"
  [ -n "$UPLOAD_URL" ] || die "no upload_url in the release answer"
fi

# ---------------------------------------------------------------- 4. the assets
step "4. Upload the three assets"
upload() {
  local file="$1" name="$2" code
  if [ ! -f "$file" ]; then
    say "  missing: $file"
    return 1
  fi
  if [ "$DRY" = 1 ]; then
    say "  would upload $name ($(stat -c %s "$file") bytes)"
    return 0
  fi
  code="$(curl -s -o "$TMP/asset.json" -w '%{http_code}' \
    -X POST -H "Authorization: token $TOKEN" -H 'Content-Type: application/octet-stream' \
    --data-binary @"$file" "$UPLOAD_URL?name=$name")"
  say "  upload $name: $code"
  if [ "$code" != "201" ]; then
    grep -o '"message": *"[^"]*"' "$TMP/asset.json" | head -2
    return 1
  fi
  return 0
}

if [ "$DRY" = 1 ]; then
  upload "$INSTALLER" "$ASSET"
  upload "$BLOCKMAP" "$ASSET.blockmap"
  upload "$MANIFEST" "latest.yml"
else
  upload "$INSTALLER" "$ASSET" || die "installer upload failed"
  upload "$BLOCKMAP" "$ASSET.blockmap" || say "  warning: blockmap upload failed; full downloads still work"
  upload "$MANIFEST" "latest.yml" || die "latest.yml upload failed"
fi

# ------------------------------------------------------- 5. the feed files on disk
step "5. Write the tag into site/updates"
REDIRECTS="$SITE_UPDATES/_redirects"
if [ "$DRY" = 1 ]; then
  say "  would write the tag $TAG into site/updates/_redirects with src/script/redirects.ts"
  say "  would copy dist/latest.yml to site/updates/latest.yml"
  grep -o 'releases/download/v[0-9.]*' "$REDIRECTS" 2>/dev/null | head -1 |
    sed 's/^/  current: /'
else
  # One writer for this file: the same generator push.ts uses, so the tag, the asset name and the rules cannot drift.
  bun run "$ROOT/src/script/redirects.ts" --version "$VERSION" --repo "$OWNER/$PROJECT" --out "$SITE_UPDATES" \
    || die "redirect generation failed"
  cp "$MANIFEST" "$SITE_UPDATES/latest.yml"
  say "  redirects now point at $TAG"
  grep -o 'releases/download/v[0-9.]*' "$REDIRECTS" | head -1 | sed 's/^/  now: /'
fi

# ----------------------------------------------------------------- 6. the deploys
step "6. Deploy the two Pages projects"
deploy() {
  local dir="$1" project="$2"
  if [ "$DRY" = 1 ]; then
    say "  would run: bunx wrangler pages deploy $dir --project-name $project --branch main"
    return 0
  fi
  ( cd "$ROOT" && bunx wrangler pages deploy "$dir" --project-name "$project" \
    --branch main --commit-dirty=true ) || die "deploy of $project failed"
}

deploy site "$PROJECT"
deploy site/updates vintagecode-updates

# ----------------------------------------------------------- 7. the public checks
step "7. Check the public URLs"
fail=0
check() {
  local name="$1" want="$2" got="$3"
  if [ "$got" = "$want" ]; then
    say "  PASS $name ($got)"
  else
    say "  FAIL $name ($got, want $want)"
    fail=1
  fi
}

if [ "$DRY" = 1 ]; then
  say "  would expect: releases/latest 302, latest.yml 200, installer 206"
else
  check "releases/latest" 302 "$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 \
    "https://github.com/$OWNER/$PROJECT/releases/latest")"
  check "latest.yml" 200 "$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 \
    "https://vintagecode-updates.pages.dev/latest.yml")"
  check "installer" 206 "$(curl -sL -o /dev/null -r 0-1023 -w '%{http_code}' --max-time 90 \
    "https://vintagecode-updates.pages.dev/vintagecode-desktop-win-x64.exe")"
fi

step "Done"
if [ "$DRY" = 1 ]; then
  say "Dry run finished. Nothing was built, uploaded or deployed."
elif [ "$fail" = 0 ]; then
  say "Released $TAG."
  say "  https://github.com/$OWNER/$PROJECT/releases/tag/$TAG"
else
  say "Some checks failed. Look at step 7 above."
  exit 1
fi
