#!/bin/sh
# Stop hook: the orchestrator may not end a turn while an agent's task list is fully ticked
# but carries no acceptance line of his own.
#
# A task list in .local/tasks/*.md changed within the last day, with no open "- [ ]" item, must hold one of:
#   ПРИЁМКА ОРКЕСТРАТОРА: принято <path to his own motion sheet, a file named own-*.png under shots/>
#   ПРИЁМКА ОРКЕСТРАТОРА: не принято <reason>
# "принято" counts only if that file exists. Frames shot by the agent are not his own check.

input=$(cat)
# a second stop in a row after this hook has already spoken is let through, so it can never loop
if printf '%s' "$input" | jq -e '.stop_hook_active == true' >/dev/null 2>&1; then exit 0; fi

dir="${CLAUDE_PROJECT_DIR:-.}"
tasks="$dir/.local/tasks"
[ -d "$tasks" ] || exit 0

bad=""
for f in $(find "$tasks" -name '*.md' -mtime -1 ! -name 'README.md' 2>/dev/null); do
  # an open item means the work still goes on: nothing to accept yet
  if grep -q '^[[:space:]]*- \[ \]' "$f"; then continue; fi
  # a list with no ticked item is not an agent's finished list
  if ! grep -q '^[[:space:]]*- \[x\]' "$f"; then continue; fi
  if grep -q '^ПРИЁМКА ОРКЕСТРАТОРА: не принято' "$f"; then continue; fi
  sheet=$(grep -o '^ПРИЁМКА ОРКЕСТРАТОРА: принято [^ ]*' "$f" | head -1 | awk '{print $4}')
  case "$sheet" in
    shots/*own-*.png) [ -f "$dir/$sheet" ] && continue ;;
  esac
  bad="$bad $(basename "$f")"
done

[ -z "$bad" ] && exit 0

reason="Список исполнителя закрыт, а твоей приёмки нет:$bad. Не заканчивай ход. Сам сними в игре лист движения (12 кадров через 33 мс, с поворотом камеры, 844x390) в shots/<работа>/own-*.png, посмотри его, и впиши в список строку «ПРИЁМКА ОРКЕСТРАТОРА: принято <путь>» или «ПРИЁМКА ОРКЕСТРАТОРА: не принято <причина>». Кадры исполнителя своей проверкой не считаются."
jq -n --arg r "$reason" '{decision: "block", reason: $r}'
