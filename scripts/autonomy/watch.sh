#!/usr/bin/env bash
# Runs the project checks on a timer and writes a log. It never edits code.
# Use: bash scripts/autonomy/watch.sh [hours] [seconds-between-rounds]
set -u

HOURS="${1:-7}"
INTERVAL="${2:-900}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/logs/autonomy"
mkdir -p "$OUT"
LOG="$OUT/watch-$(date +%Y%m%d-%H%M%S).log"
FAILS=0
ROUNDS=0
END=$(( $(date +%s) + HOURS * 3600 ))

say() { printf '%s %s\n' "$(date +%H:%M:%S)" "$*" >>"$LOG"; }

# run <name> <dir> <command...>
run() {
  local name="$1" dir="$2"
  shift 2
  local tmp
  tmp="$(mktemp)"
  if ( cd "$dir" && "$@" >"$tmp" 2>&1 ); then
    say "PASS $name"
  else
    FAILS=$((FAILS + 1))
    say "FAIL $name"
    tail -30 "$tmp" | sed 's/^/    /' >>"$LOG"
    cp "$tmp" "$OUT/failed-$name.log"
  fi
  rm -f "$tmp"
}

# follow <name> <url>: follow redirects, pass only on 200
follow() {
  local code
  code="$(curl -sL -o /dev/null -w '%{http_code}' --max-time 30 "$2" 2>/dev/null)"
  if [ "$code" = "200" ]; then
    say "PASS $1 (200)"
  else
    FAILS=$((FAILS + 1))
    say "FAIL $1 ($code)"
  fi
}

# ranged <name> <url>: pass on 200 or 206 with bytes, so a big file is not fetched
ranged() {
  local code
  code="$(curl -sL -o /dev/null -r 0-1023 -w '%{http_code}' --max-time 45 "$2" 2>/dev/null)"
  if [ "$code" = "206" ] || [ "$code" = "200" ]; then
    say "PASS $1 ($code)"
  else
    FAILS=$((FAILS + 1))
    say "FAIL $1 ($code)"
  fi
}

# http <name> <url>: pass only on 200
http() {
  local code
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$2" 2>/dev/null)"
  if [ "$code" = "200" ]; then
    say "PASS $1 (200)"
  else
    FAILS=$((FAILS + 1))
    say "FAIL $1 ($code)"
  fi
}

# Keep the last 20 logs, so a long run cannot fill the disk.
ls -1t "$OUT"/watch-*.log 2>/dev/null | tail -n +21 | xargs -r rm -f

BAD_ROUNDS=0

say "start: $HOURS hours, one round each $INTERVAL s, log $LOG"
while [ "$(date +%s)" -lt "$END" ]; do
  ROUNDS=$((ROUNDS + 1))
  BEFORE=$FAILS
  say "round $ROUNDS"
  run typecheck "$ROOT/src/packages/desktop" bun run typecheck
  run app-tests "$ROOT/src/packages/app" bun test --conditions=solid --isolate \
    --preload ../ui/test/solid-jsx.ts --preload ./happydom.ts \
    ./src/shell/usage-reset/machine.test.ts
  run keystore-tests "$ROOT/keystore" bun test
  run reset-script "$ROOT" bun scripts/check-reset.ts
  http license-health "https://vintagecode-license.vintagecode.workers.dev/health"
  http site "https://vintagecode.pages.dev"
  http updates-manifest "https://vintagecode-updates.pages.dev/latest.yml"
  follow release-latest "https://github.com/syace01/vintagecode/releases/latest"
  ranged installer "https://vintagecode-updates.pages.dev/vintagecode-desktop-win-x64.exe"
  # Recorded, not counted. The live page is older than this tree and the owner has not deployed it yet, so a FAIL here
  # every round would stop the loop after three and hide everything else. The daily `tls.yml` job reports it by name.
  say "live page:   $(cd "$ROOT" && bun scripts/check-live.ts https://vintagecode.pages.dev site/index.html 2>&1 | head -1)"
  say "live feed:   $(cd "$ROOT" && bun scripts/check-live.ts https://vintagecode-updates.pages.dev/latest.yml site/updates/latest.yml 2>&1 | head -1)"
  say "release:     $(cd "$ROOT" && bun scripts/check-release.ts 2>&1 | head -1)"
  say "github actions: $(curl -s --max-time 20 \
    'https://api.github.com/repos/syace01/vintagecode/actions/runs?per_page=1' \
    | grep -o '"conclusion": *"[a-z_]*"' | head -1)"
  if [ "$FAILS" -gt "$BEFORE" ]; then
    BAD_ROUNDS=$((BAD_ROUNDS + 1))
  else
    BAD_ROUNDS=0
  fi

  if [ "$ROUNDS" -eq 1 ] && [ "$FAILS" -gt 0 ]; then
    say "first round has failures: see $OUT/failed-*.log"
  fi

  # Three bad rounds in a row is not a network blip: stop and leave the logs for a person.
  if [ "$BAD_ROUNDS" -ge 3 ]; then
    say "stopping after three bad rounds: see $OUT/failed-*.log"
    exit 1
  fi

  sleep "$INTERVAL"
done

say "done: $ROUNDS rounds, $FAILS failures"
echo "$LOG"
