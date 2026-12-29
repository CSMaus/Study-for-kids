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
# 29.12.2026, the owner: the lock is the orchestrator's only. A session whose id stands in .local/idle-gate-off.txt
# (one id a line) is not the orchestrator (it discusses ideas and makes prototypes) and ends its turns freely.
session=$(printf '%s' "$input" | jq -r '.session_id // empty' 2>/dev/null)
off="$dir/.local/idle-gate-off.txt"
if [ -n "$session" ] && [ -f "$off" ] && grep -qxF "$session" "$off"; then exit 0; fi
queue="$dir/.local/queue.md"
[ -f "$queue" ] || exit 0
open=$(grep -c '^[[:space:]]*- \[ \]' "$queue")
[ "$open" -gt 0 ] || exit 0
grep -q '^ЖДУ ВЛАДЕЛИЦУ: .' "$queue" && exit 0

# 29.12.2026, the owner: the hook speaks only after 4 minutes with nothing done. It runs beside the session (asyncRewake in
# settings.json): the turn ends at once, and exit code 2 at the end of this file wakes the orchestrator. If the transcript was
# written to meanwhile (her message, a new turn), this wait is over: the end of that turn begins its own.
transcript=$(printf '%s' "$input" | jq -r '.transcript_path // empty' 2>/dev/null)
settle="${IDLE_SETTLE:-10}"
sleep "$settle"
before=$(stat -f %m "$transcript" 2>/dev/null)
sleep "${IDLE_WAIT:-230}"
[ "$(stat -f %m "$transcript" 2>/dev/null)" = "$before" ] || exit 0
# (she may have written the line, or the queue may have been emptied, while this waited)
grep -q '^ЖДУ ВЛАДЕЛИЦУ: .' "$queue" && exit 0
open=$(grep -c '^[[:space:]]*- \[ \]' "$queue")
[ "$open" -gt 0 ] || exit 0

# a vitest or a browser script that runs now
# 28.12.2026: running work no longer lets the turn end. On the night of 28.12 the turn ended while two agents
# worked; they finished 20 minutes later and nobody picked their reports up for 10.5 hours.
# While work runs, the orchestrator stays in the turn and does his own part of the queue. No `sleep`: the owner forbade it on 28.12.
# 28.12.2026, evening: waiting inside the turn meant `sleep`, and the owner forbade it. So while work runs the turn may end,
# and the session's cron watchdog (CronCreate, every 15 minutes, fires only when the session is idle) wakes the orchestrator.
# The watchdog lives only in the session: after a restart or a compaction it must be created again (.local/AFTER-COMPACT.md says so).
if pgrep -f 'node.*vitest|chrome-headless-shell|node scripts/browser' >/dev/null 2>&1; then exit 0; fi

# an agent of this session that wrote within the last 6 minutes
if [ -n "$transcript" ]; then
  agents="${transcript%.jsonl}/subagents"
  if [ -d "$agents" ] && [ -n "$(find "$agents" -name 'agent-*.jsonl' -mmin -6 2>/dev/null | head -1)" ]; then exit 0; fi
fi

next=$(grep -m1 '^[[:space:]]*- \[ \]' "$queue" | cut -c1-200)
reason="В очереди владелицы (.local/queue.md) открыто пунктов: $open, а уже 4 минуты ничего не работает: нет живого исполнителя, нет прогона, нет браузера. Запусти следующий пункт сейчас (исполнитель и его наблюдатель, либо сделай шаг сам инструментами): $next. Закончить ход без работы можно только с настоящим вопросом к ней, записанным в очередь строкой «ЖДУ ВЛАДЕЛИЦУ: <вопрос>», если от него зависят все открытые пункты."
printf '%s\n' "$reason" >&2
exit 2
