#!/bin/sh
# Stop hook: the orchestrator may not end a turn while the owner's queue holds open work and nothing is running.
#
# The queue is .local/queue.md: every line "- [ ] ..." is a piece of work the owner has ordered, in her order.
# While one is open, a turn may end only if work is going on right now:
#   - an agent of this session wrote to its transcript within the last 6 minutes, or
#   - a vitest or a browser script is running, or
#   - the queue holds a line "ЖДУ ВЛАДЕЛИЦУ: <the question>" (a real fork that only she can decide; every other item must still be blocked by it).
# Words such as "I go on" do not count: only a running thing does.

input=$(cat)
# a second stop in a row is NOT let through: the lock holds until work runs or the queue says he waits for her.
# (it cannot loop for ever: starting an agent, a run, or writing the "ЖДУ ВЛАДЕЛИЦУ" line opens it)

dir="${CLAUDE_PROJECT_DIR:-.}"
queue="$dir/.local/queue.md"
[ -f "$queue" ] || exit 0
open=$(grep -c '^[[:space:]]*- \[ \]' "$queue")
[ "$open" -gt 0 ] || exit 0
grep -q '^ЖДУ ВЛАДЕЛИЦУ: .' "$queue" && exit 0

# a vitest or a browser script that runs now
if pgrep -f 'node.*vitest|chrome-headless-shell|node scripts/browser' >/dev/null 2>&1; then exit 0; fi

# an agent of this session that wrote within the last 6 minutes
transcript=$(printf '%s' "$input" | jq -r '.transcript_path // empty' 2>/dev/null)
if [ -n "$transcript" ]; then
  agents="${transcript%.jsonl}/subagents"
  if [ -d "$agents" ] && [ -n "$(find "$agents" -name 'agent-*.jsonl' -mmin -6 2>/dev/null | head -1)" ]; then exit 0; fi
fi

next=$(grep -m1 '^[[:space:]]*- \[ \]' "$queue" | cut -c1-200)
reason="В очереди владелицы (.local/queue.md) открыто пунктов: $open, а сейчас ничего не работает: нет живого исполнителя, нет прогона, нет браузера. Не заканчивай ход. Запусти следующий пункт сейчас (исполнитель и его наблюдатель, либо сделай шаг сам инструментами): $next. Закончить ход без работы можно только с настоящим вопросом к ней, записанным в очередь строкой «ЖДУ ВЛАДЕЛИЦУ: <вопрос>», если от него зависят все открытые пункты."
jq -n --arg r "$reason" '{decision: "block", reason: $r}'
