#!/bin/zsh
# runs the accessibility scan on every route of the app in one mode and writes the log named
# usage: zsh scripts/browser/sweep.sh light <log file>; the dev server address is the third argument, 1273 by default
# the pages of the app, and for each topic its page, its lesson and its two houses; the lesson and the houses are walked step by step
# (every step before the answer, with the hint and after the answer, and the page of the end: STEPS=1, scripts/browser/walk.mjs)
# the topics are those of src/lessons/topics/index.ts; a topic added there is added here
MODE=${1:-light}
OUT=${2:?log file}
: > "$OUT"
BASE=${3:-http://localhost:1273}
TOPICS=(addition subtraction multiplication)
for r in / /sandbox /grownup /save /kit /castle; do
  MODE=$MODE node scripts/browser/a11y.mjs "$BASE$r" >> "$OUT" 2>&1
done
for t in $TOPICS; do
  MODE=$MODE node scripts/browser/a11y.mjs "$BASE/topics/$t" >> "$OUT" 2>&1
  for r in lesson house/a house/b; do
    MODE=$MODE STEPS=1 node scripts/browser/a11y.mjs "$BASE/topics/$t/$r" >> "$OUT" 2>&1
  done
done
echo "SWEEP DONE" >> "$OUT"
