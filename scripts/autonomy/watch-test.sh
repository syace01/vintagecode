#!/usr/bin/env bash
# Proves the watcher's stop rule from scripts/autonomy/watch.sh.
#   - three bad rounds in a row ends it with exit 1
#   - one good round resets the count, so the stop lands three rounds later
#   - failing every other round never stops it
# `bun` and `curl` are replaced by stubs, so a round passes or fails on the round
# number alone: no build, no network, no writes into the repo.
# Use: bash scripts/autonomy/watch-test.sh
set -u

SRC="$(cd "$(dirname "$0")" && pwd)/watch.sh"
PASSED=0
FAILED=0

ok() { printf 'PASS %s\n' "$*"; PASSED=$((PASSED + 1)); }
bad() { printf 'FAIL %s\n' "$*"; FAILED=$((FAILED + 1)); }

if [ ! -f "$SRC" ]; then
  printf 'FAIL watch.sh not found at %s\n' "$SRC"
  exit 1
fi

# make_stubs <bin-dir> <mode>
#   bad          every round fails
#   reset-once   round 3 passes, every other round fails
#   every-third  rounds 3, 6, 9 pass, the rest fail
make_stubs() {
  local bin="$1" mode="$2"
  mkdir -p "$bin"

  # Reads the round the watcher is in from its own log; 0 before round 1.
  cat >"$bin/_round" <<'STUB'
#!/usr/bin/env bash
log="$(ls -1t "$WATCH_TEST_ROOT"/logs/autonomy/watch-*.log 2>/dev/null | head -1)"
if [ -z "$log" ]; then echo 0; exit 0; fi
grep -c ' round [0-9][0-9]*$' "$log" || true
STUB

  cat >"$bin/bun" <<STUB
#!/usr/bin/env bash
round="\$("\$(dirname "\$0")/_round")"
case "$mode" in
  bad) exit 1 ;;
  reset-once) [ "\$round" = "3" ] && exit 0; exit 1 ;;
  every-third) [ "\$round" -gt 0 ] && [ \$(( \$round % 3 )) -eq 0 ] && exit 0; exit 1 ;;
esac
exit 1
STUB

  # curl answers the way the watcher reads it: -w '%{http_code}' on stdout.
  cat >"$bin/curl" <<STUB
#!/usr/bin/env bash
round="\$("\$(dirname "\$0")/_round")"
code=000
case "$mode" in
  bad) ;;
  reset-once) [ "\$round" = "3" ] && code=200 ;;
  every-third) [ "\$round" -gt 0 ] && [ \$(( \$round % 3 )) -eq 0 ] && code=200 ;;
esac
printf '%s' "\$code"
STUB

  chmod +x "$bin/_round" "$bin/bun" "$bin/curl"
}

# run_case <name> <mode> <wait-seconds> <expect: stop|alive>
run_case() {
  local name="$1" mode="$2" seconds="$3" expect="$4"
  local root pid waited=0 still=0 code=0 log rounds stopline got

  root="$(mktemp -d)"
  export WATCH_TEST_ROOT="$root"
  mkdir -p "$root/scripts/autonomy" "$root/bin" \
    "$root/src/packages/desktop" "$root/src/packages/app" "$root/keystore"
  cp "$SRC" "$root/scripts/autonomy/watch.sh"
  make_stubs "$root/bin" "$mode"

  # One hour of wall clock so the loop's own end never fires, no gap between rounds.
  ( PATH="$root/bin:$PATH" bash "$root/scripts/autonomy/watch.sh" 1 0 ) \
    >"$root/out" 2>&1 &
  pid=$!

  while kill -0 "$pid" 2>/dev/null && [ "$waited" -lt $((seconds * 5)) ]; do
    sleep 0.2
    waited=$((waited + 1))
  done

  if kill -0 "$pid" 2>/dev/null; then
    still=1
    kill -TERM "$pid" 2>/dev/null
  fi
  wait "$pid" 2>/dev/null
  code=$?

  log="$(ls -1t "$root"/logs/autonomy/watch-*.log 2>/dev/null | head -1)"
  if [ -z "$log" ]; then
    bad "$name — the watcher wrote no log"
    rm -rf "$root"
    return
  fi

  rounds="$(grep -c ' round [0-9][0-9]*$' "$log" || true)"
  stopline="$(grep -c 'stopping after three bad rounds' "$log" || true)"

  if [ "$expect" = "stop" ]; then
    got=stop
    if [ "$still" -eq 1 ]; then got=alive; fi
    if [ "$got" != "stop" ]; then
      bad "$name — it was still running after ${seconds}s; three bad rounds did not stop it"
    elif [ "$code" -ne 1 ]; then
      bad "$name — it stopped but exited $code, not 1"
    elif [ "$stopline" -eq 0 ]; then
      bad "$name — it stopped without the 'three bad rounds' line"
    else
      ok "$name — exited 1 after $rounds rounds"
      printf '     rounds: %s, stop line: yes, exit: %s\n' "$rounds" "$code"
    fi
  else
    if [ "$stopline" -ne 0 ]; then
      bad "$name — it stopped, but no three bad rounds were in a row"
    elif [ "$rounds" -lt 6 ]; then
      bad "$name — only $rounds rounds in ${seconds}s, too few to trust"
    elif [ "$code" -eq 1 ]; then
      bad "$name — exited 1 while rounds were not three deep"
    else
      ok "$name — still running after $rounds rounds"
      printf '     rounds: %s, stop line: no, exit: %s (killed)\n' "$rounds" "$code"
    fi
  fi

  rm -rf "$root"
}

run_case "three bad rounds stop the watcher" bad 40 stop
run_case "a good round resets the count" reset-once 60 stop
# 20 s, not 6: a round takes about a second on Git Bash for Windows, and the case needs
# six rounds before it can tell a live loop from a stopped one.
run_case "a failure every other round never stops it" every-third 20 alive

printf '\n%d passed, %d failed\n' "$PASSED" "$FAILED"
[ "$FAILED" -eq 0 ]
