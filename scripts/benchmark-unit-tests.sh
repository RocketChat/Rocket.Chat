#!/usr/bin/env bash
set -euo pipefail

# Give both modes a cold temporary cache, including Jest's transforms.
TMPDIR=$(mktemp -d "$RUNNER_TEMP/unit-${METEOR_TEST_ISOLATION}-XXXXXX")
export TMPDIR
samples="$TMPDIR/memory-kib"
while :; do awk '/^MemAvailable:/ { print $2 }' /proc/meminfo; sleep 1; done > "$samples" &
sampler=$!
trap 'kill "$sampler" 2>/dev/null || true' EXIT

# The workflow restores the same prebuilt packages for both runs.
started=$SECONDS
status=0
yarn testunit --only --root-turbo-json="$RUNNER_TEMP/turbo-benchmark.json" --concurrency="$WORKSPACE_CONCURRENCY" || status=$?
elapsed=$((SECONDS - started))
result=passed
if (( status != 0 )); then result="failed (exit $status)"; fi
ram=$(awk 'NR == 1 || $1 < min { min = $1 } END { if (NR) printf "%.2f GiB", min / 1048576; else print "unavailable" }' "$samples")
printf 'Concurrency %s | Isolation %s | %s | %ss elapsed | Lowest available RAM: %s\n' \
  "$WORKSPACE_CONCURRENCY" "$METEOR_TEST_ISOLATION" "$result" "$elapsed" "$ram" | tee -a "$GITHUB_STEP_SUMMARY"
exit "$status"
