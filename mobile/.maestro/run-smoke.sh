#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
# The installed QA build reads this loopback service via adb reverse or iOS Simulator.
output=${MAESTRO_OUTPUT:-../.maestro-output}
mkdir -p "$output"
node fixture.mjs > "$output/fixture.log" 2>&1 &
fixture_pid=$!
trap 'kill "$fixture_pid" 2>/dev/null || true; wait "$fixture_pid" 2>/dev/null || true' EXIT
for _ in {1..30}; do
  kill -0 "$fixture_pid" || { cat "$output/fixture.log" >&2; exit 1; }
  if grep -qx ready "$output/fixture.log"; then break; fi
  sleep 1
done
grep -qx ready "$output/fixture.log"
maestro test --debug-output "$output" flows/visitor-smoke.yaml
