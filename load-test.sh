#!/bin/bash
#
# CacheLab load tester — adapted from Next.js / Clerk version
#
# Usage:
#   ./load-test.sh <PATH> [CLERK_SESSION_TOKEN]
#
# Examples (all app routes are protected - needs Clerk __session cookie):
#   ./load-test.sh /products?strategy=none "your_session_token_here"
#   ./load-test.sh /products?strategy=react-cache "your_session_token_here"
#   ./load-test.sh /products?strategy=use-cache "your_session_token_here"
#   ./load-test.sh /dashboard "your_session_token_here"
#   ./load-test.sh /admin "your_session_token_here"
#
# Get the session token from DevTools:
#   Application > Cookies > localhost:3000 > __session > Value
#
# Env overrides:
#   BASE_URL="http://localhost:3000" ./load-test.sh /products?strategy=use-cache "$TOKEN"
#   DURATION=60 CONCURRENCY="1 3 5 10" ./load-test.sh /products?strategy=use-cache "$TOKEN"
#
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000}"
PATH_TO_TEST="${1:-/}"
AUTH_VALUE="${2:-}"
DURATION="${DURATION:-30}"
CONCURRENCY="${CONCURRENCY:-3 5 10}"
RESULTS_DIR="load-test-results"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

mkdir -p "$RESULTS_DIR"

# Derive a clean label from the path for filenames
label=$(echo "$PATH_TO_TEST" | sed 's|[/?=]|_|g; s|^_||; s|_$||')
[ -z "$label" ] && label="homepage"

SUMMARY="$RESULTS_DIR/${TIMESTAMP}_${label}_summary.txt"

echo "======================================" | tee "$SUMMARY"
echo "CacheLab Load Test" | tee -a "$SUMMARY"
echo "URL:      ${BASE_URL}${PATH_TO_TEST}" | tee -a "$SUMMARY"
echo "Duration: ${DURATION}s per concurrency level" | tee -a "$SUMMARY"
echo "Auth:     $([ -n "$AUTH_VALUE" ] && echo "Clerk __session cookie" || echo "none (protected routes will redirect to sign-in)")" | tee -a "$SUMMARY"
echo "======================================" | tee -a "$SUMMARY"
echo "" | tee -a "$SUMMARY"

run_ab_test() {
  local concurrency="$1"
  local outfile="$RESULTS_DIR/${TIMESTAMP}_${label}_c${concurrency}.txt"
  local auth_flags=()

  if [ -n "$AUTH_VALUE" ]; then
    auth_flags=(-C "__session=${AUTH_VALUE}")
  fi

  echo ">> Concurrency: ${concurrency} users | Duration: ${DURATION}s" | tee -a "$SUMMARY"

  ab -t "$DURATION" -c "$concurrency" -n 100000 -s 30 -k \
    "${auth_flags[@]+"${auth_flags[@]}"}" \
    "${BASE_URL}${PATH_TO_TEST}" > "$outfile" 2>&1 || true

  {
    grep "Requests per second"       "$outfile" || echo "  Requests per second: (error — see $outfile)"
    grep "Time per request.*mean\b"  "$outfile" || true
    grep "  50%"                     "$outfile" || true
    grep "  90%"                     "$outfile" || true
    grep "  99%"                     "$outfile" || true
    grep "Complete requests"         "$outfile" || true
    grep "Failed requests"           "$outfile" || true
    grep "Non-2xx responses"         "$outfile" || true
    echo ""
  } | tee -a "$SUMMARY"
}

for concurrency in $CONCURRENCY; do
  run_ab_test "$concurrency"
done

echo "======================================" | tee -a "$SUMMARY"
echo "Results saved to: $RESULTS_DIR/" | tee -a "$SUMMARY"
echo "Summary:          $SUMMARY" | tee -a "$SUMMARY"
