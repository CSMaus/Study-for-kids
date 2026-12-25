#!/bin/sh
# PreToolUse hook for Bash (the owner's hard rule of 24.12.2026: the computer must not be overloaded).
# Denies:
#   - a vitest run while any vitest already runs on this computer (one at a time, for me and every agent);
#   - a vitest run without --maxWorkers=1;
#   - a script of scripts/browser/ while a headless browser already runs (one browser at a time).
# Reads the hook JSON on stdin; prints a deny decision or nothing.

cmd=$(jq -r '.tool_input.command // ""')

deny() {
  jq -cn --arg r "$1" '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: $r}}'
  exit 0
}

# a command that starts vitest: npx/pnpm/yarn/bunx vitest, node_modules/.bin/vitest, a bare vitest, npm/pnpm/yarn test
if printf '%s' "$cmd" | grep -Eq '((npx|bunx|yarn|pnpm( exec)?|node_modules/\.bin/)[[:space:]]*vitest)|(^|[;&|(][[:space:]]*)vitest([[:space:]]|$)|(npm|pnpm|yarn)[[:space:]]+(run[[:space:]]+)?test([[:space:]]|$)'; then
  running=$(ps -Ao args= | grep -c '[v]itest')
  if [ "$running" -gt 0 ]; then
    deny "Жёсткое правило владельца: только один vitest за раз на всём компьютере. Сейчас уже работает процесс vitest: $running. Дождись, пока он закончится (ps -Ao pid,args | grep '[v]itest'), и не запускай второй."
  fi
  if ! printf '%s' "$cmd" | grep -Eq -- '--maxWorkers[= ]?1([^0-9]|$)'; then
    deny "Жёсткое правило владельца: vitest только в один поток, с --maxWorkers=1, например: npx vitest related <файлы> --run --maxWorkers=1."
  fi
fi

# a browser script while a headless browser already runs
if printf '%s' "$cmd" | grep -Eq 'scripts/browser/[^[:space:]]+\.mjs'; then
  browsers=$(ps -Ao args= | grep -c '[c]hrome-headless-shell.*--remote-debugging')
  if [ "$browsers" -gt 0 ]; then
    deny "Жёсткое правило владельца: только один безголовый браузер за раз. Сейчас уже открыт браузер: $browsers. Дождись, пока прогон закончится и браузер закроется."
  fi
fi
exit 0
