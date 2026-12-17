#!/bin/zsh
# runs the accessibility scan on every route of the app in one mode and writes the log named
# usage: zsh scripts/browser/sweep.sh light <log file>; the dev server address is the third argument, 1273 by default
# the list of routes is the pages the app has now; a page added later is added here
MODE=${1:-light}
OUT=${2:?log file}
: > "$OUT"
BASE=${3:-http://localhost:1273}
for r in / /sandbox /grownup /topics/addition /topics/addition/lesson /topics/addition/house/a /topics/addition/house/b /kit; do
  MODE=$MODE node scripts/browser/a11y.mjs "$BASE$r" >> "$OUT" 2>&1
done
echo "SWEEP DONE" >> "$OUT"
