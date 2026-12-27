#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
node cli.mjs
if bad=$(node cli.mjs --demo NOTICE.md 2>&1); then exit 1; fi
printf "%s\n" "$bad" | grep -q "^Cannot complete: json$"
echo "Malformed JSON rejected"
node tests/check.mjs
"${PYTHON:-python3}" -B tests/reference.py
node tests/benchmark.mjs
if [ "${BROWSER_TESTS:-0}" = 1 ]; then
  export CAPTURE="${CAPTURE:-preview}"
  node tests/browser.cjs
  "${PYTHON:-python3}" -B tests/print.py "$CAPTURE/atlas.pdf"
fi
