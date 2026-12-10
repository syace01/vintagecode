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

say "start: $HOURS hours, one round each $INTERVAL s, log $LOG"
while [ "$(date +%s)" -lt "$END" ]; do
  ROUNDS=$((ROUNDS + 1))
  say "round $ROUNDS"
  run typecheck "$ROOT/src/packages/desktop" bun run typecheck
  run app-tests "$ROOT/src/packages/app" bun test --conditions=solid --isolate \
    --preload ../ui/test/solid-jsx.ts --preload ./happydom.ts \
    ./src/shell/usage-reset/machine.test.ts
  run keystore-tests "$ROOT/keystore" bun test
  http license-health "https://vintagecode-license.vintagecode.workers.dev/health"
  http site "https://vintagecode.pages.dev"
  say "github actions: $(curl -s --max-time 20 \
    'https://api.github.com/repos/syace01/vintagecode/actions/runs?per_page=1' \
    | grep -o '"conclusion": *"[a-z_]*"' | head -1)"
  if [ "$ROUNDS" -eq 1 ] && [ "$FAILS" -gt 0 ]; then
    say "first round has failures: see $OUT/failed-*.log"
  fi
  sleep "$INTERVAL"
done

say "done: $ROUNDS rounds, $FAILS failures"
echo "$LOG"
