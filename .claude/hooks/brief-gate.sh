#!/bin/sh
# PreToolUse hook on Agent: a brief to an executor must be one small step.
# On 28.12.2026 the briefs grew to 60-70 minute steps of 6-8 large items, with whole files to read and whole-page shoots;
# each executor then took 25-37 minutes and 250-360 thousand tokens. The owner noticed it. The rule of small steps was
# written down long before and did not hold, so this gate holds it:
#   - the brief names the executor's card (.local/BRIEF.md), where the rules, the budget and the manner live once;
#   - the brief is one thing (at most 6000 characters), and it is detailed about the code: a line "Карта: ..." names the code map
#     of the place and the exact functions, files and lines to change and how they are tied, so the executor does not scan the code;
#   - the brief states its budget in a line "Бюджет: ...".
input=$(cat)
prompt=$(printf '%s' "$input" | jq -r '.tool_input.prompt // empty' 2>/dev/null)
[ -n "$prompt" ] || exit 0
long=$(printf '%s' "$prompt" | wc -m | tr -d ' ')
why=""
printf '%s' "$prompt" | grep -q '\.local/BRIEF\.md' || why="в задании нет ссылки на карточку исполнителя .local/BRIEF.md"
[ -z "$why" ] && ! printf '%s' "$prompt" | grep -q 'Бюджет:' && why="в задании нет строки «Бюджет: …» (минуты и токены шага)"
[ -z "$why" ] && ! printf '%s' "$prompt" | grep -q 'Карта:' && why="в задании нет строки «Карта: …»: назови карту кода места и точные функции с файлами и строками, которые менять, и как они связаны, чтобы исполнитель не искал по коду (владелица, 28.12)"
# 28.12.2026, evening: the briefs still said "find it by the name", and the executors went on searching the code (the owner saw an executor
# "looking for the constants of the world and the probe of the cost"). A brief may not send the executor to search: the orchestrator finds the
# facts himself first (the file, the line, the signature, the value of the constant, the command and what it prints) and writes them in a part "Факты:".
[ -z "$why" ] && ! printf '%s' "$prompt" | grep -q 'Факты:' && why="в задании нет раздела «Факты:»: сам найди и впиши файл, строку, подпись функции, значения констант, точную команду проверки и что она печатает. Исполнитель не ищет по коду"
found=$(printf '%s' "$prompt" | grep -o -i -E 'найди|поищи|отыщи|разыщи|по слову|по словам|по имени|посмотри в скрипте|посмотри, как|выясни, где|узнай, где' | head -3 | tr '\n' ' ')
[ -z "$why" ] && [ -n "$found" ] && why="в задании есть поручение искать по коду ($found): замени его найденным фактом (файл, строка, подпись, значение)"
[ -z "$why" ] && [ "$long" -gt 12000 ] && why="задание длиной $long знаков, предел 12000: это больше одного шага; раздели на шаги по одной вещи"
[ -n "$why" ] || exit 0
jq -n --arg r "Задание исполнителю не принято: $why. Правило: один шаг это одна вещь на 20–30 минут и до 120 тысяч токенов; правила, манера и бюджет лежат в .local/BRIEF.md, в задании только: что сделать, какие файлы и функции, что снять, что сдать." '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: $r}}'
