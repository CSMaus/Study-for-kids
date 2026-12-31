#!/bin/sh
# The lock of the PROTOTYPE WINDOW (the owner, 30.12.2026). It acts only on the sessions whose id stands in
# .local/proto-gate.txt (one id a line): the session that discusses ideas and builds prototypes. The orchestrator is not
# listed there; his lock is idle-gate.sh, and this file lets him through at once.
#
# Why it exists: on 30.12.2026 the owner gave that window eight hours of work and it ended its turn after an hour and a half,
# with a report, having done the easiest part of what she asked (the look of the cards) and having left the rest "not built".
#
# It does two things.
#
# 1. On her message (UserPromptSubmit) it puts before the window what to think over BEFORE doing anything.
#
# 2. On the end of a turn (Stop) it does not let the turn end while the window's own queue, .local/tasks/proto-queue.md,
#    is not closed honestly. A turn may end only when ALL of this holds:
#      a. no line "- [ ]" is left in the queue;
#      b. every line "- [x]" carries its proof: the word «Видел:» or «Доказательство:»;
#      c. the queue has the line "ПУНКТОВ: N" (how many requirements she set for this work) and, for each of them, a line
#         "- П<n> да: <where it is seen on the screen>" or "- П<n> ждёт её: <what only she can do>".
#         A line "- П<n> нет: ..." or "- П<n> частично: ..." keeps the lock: such a requirement is work, not a report;
#      d. the queue was saved after the last change of the work's files (the line "ПАПКА: <folder>" names them): after any
#         change of the code the requirements are walked again.
#    The only other way out is the line "ЖДУ ВЛАДЕЛИЦУ: <question>" in the queue, and only when every open item hangs on her answer.
#    Words such as "I go on" open nothing. The lock cannot loop for ever: doing the next item, or writing that line, opens it.
#
# 3. HER PAUSE IS STRONGER THAN THIS LOCK (the owner, 30.12.2026, 15:00: after her demand to pause no hook may make the window go
#    on). When she tells the window to stop or to pause, the window writes into the queue the line
#    "ПАУЗА ПО СЛОВУ ВЛАДЕЛИЦЫ: <when, and what she allowed to finish first>", finishes only what she named, and stops: with
#    that line the turn ends at once, whatever is open in the queue. The line is written only on her own word, never by the
#    window's own wish to rest, and it is removed only when she tells the window to go on.

input=$(cat)
dir="${CLAUDE_PROJECT_DIR:-.}"
session=$(printf '%s' "$input" | jq -r '.session_id // empty' 2>/dev/null)
who="$dir/.local/proto-gate.txt"
[ -n "$session" ] || exit 0
[ -f "$who" ] || exit 0
grep -qxF "$session" "$who" || exit 0

event=$(printf '%s' "$input" | jq -r '.hook_event_name // empty' 2>/dev/null)
queue="$dir/.local/tasks/proto-queue.md"

if [ "$event" = "UserPromptSubmit" ]; then
  cat <<'EOF'
ОКНО ПРОТОТИПОВ, до любого действия (замок .claude/hooks/proto-gate.sh):
0. Если она велит остановиться или запаузиться, это сильнее очереди и этого замка: запиши в .local/tasks/proto-queue.md строку «ПАУЗА ПО СЛОВУ ВЛАДЕЛИЦЫ: <когда и что она разрешила доделать>», доделай только названное ею и остановись. Если строка паузы уже стоит, а она не сказала продолжать: ответь на её вопрос и ничего не строй. Строку убирает только её слово продолжать.
1. Перечитай её сообщение целиком. Выпиши, что оно может значить в разные стороны; не бери первое, самое лёгкое чтение.
2. Каждое её требование из этого сообщения сразу запиши строкой «- [ ]» в .local/tasks/proto-queue.md (своими словами, без цитат). Отложить её требование нельзя.
3. Открой страницу требований этой работы (для карточек: .local/battle/brief.md) и сам одобренный образец. Что одобрено, правится малой правкой, а не заменяется.
4. Спроси себя: я делаю то, что она просила, или то, что легче? Что из её слов я сейчас подменяю своим? Что увидит ребёнок?
5. Ход не закончится, пока очередь не закрыта с доказательствами и сверка с её требованиями не пройдена заново после последней правки.
EOF
  exit 0
fi

think="Прежде чем продолжать, подумай и ответь себе письменно в очереди: (1) что именно она просила, по пунктам её требований, а не по моим проверкам; (2) что из этого видно на экране сейчас, а что я подменил своим или отложил сам; (3) что я сделал легче, чем она просила, и почему; (4) что увидит и поймёт ребёнок. Отчёт не работа: требование, которое «не построено», это открытый пункт очереди. Сделай следующий пункт сейчас, своими руками."
stop() { printf '%s\n%s\n' "$1" "$think" >&2; exit 2; }

[ -f "$queue" ] || stop "У окна прототипов нет очереди задач (.local/tasks/proto-queue.md). Заведи её: каждое требование владелицы строкой «- [ ]», строка «ПУНКТОВ: N», строка «ПАПКА: <папка работы>», раздел сверки."
# (her pause: the turn ends at once, whatever is open)
grep -q '^ПАУЗА ПО СЛОВУ ВЛАДЕЛИЦЫ: .' "$queue" && exit 0
# (31.12.2026, the owner: the window stopped again and again with a small part done. The cause was here: the line «ЖДУ ВЛАДЕЛИЦУ»
#  stood in the queue for ever and opened the lock at every stop. It opens nothing any more: a question to her never holds the work.
#  And the lock now also holds by the FULL list of what she asked in all the talks, .local/tasks/proto-backlog.md: while one line
#  «- [ ]» is left there, the turn does not end. The only way out is her own pause, the line above.)
backlog="$dir/.local/tasks/proto-backlog.md"
[ -f "$backlog" ] || stop "Ход не закончен: нет полного списка её требований (.local/tasks/proto-backlog.md). Заведи его: каждое, что она описывала в разговорах, строкой «- [ ]» или «- [x] … Видел:»."
left=$(grep -c '^[[:space:]]*- \[ \]' "$backlog")
if [ "$left" -gt 0 ]; then
  nextb=$(grep -m1 '^[[:space:]]*- \[ \]' "$backlog" | cut -c1-260)
  stop "Ход не закончен: в полном списке её требований (.local/tasks/proto-backlog.md) не сделано: $left. Отчёт и вопрос к ней работу не останавливают. Делай следующее сейчас: $nextb"
fi
bareb=$(grep '^[[:space:]]*- \[x\]' "$backlog" | grep -Evc 'Видел:|Доказательство:')
[ "$bareb" -eq 0 ] || stop "Ход не закончен: в полном списке $bareb закрытых строк без «Видел:» или «Доказательство:»."

open=$(grep -c '^[[:space:]]*- \[ \]' "$queue")
if [ "$open" -gt 0 ]; then
  next=$(grep -m1 '^[[:space:]]*- \[ \]' "$queue" | cut -c1-240)
  stop "Ход не закончен: в очереди окна прототипов (.local/tasks/proto-queue.md) открыто пунктов: $open. Следующий: $next"
fi

bare=$(grep '^[[:space:]]*- \[x\]' "$queue" | grep -Evc 'Видел:|Доказательство:')
[ "$bare" -eq 0 ] || stop "Ход не закончен: в очереди $bare закрытых пунктов без доказательства («Видел:» или «Доказательство:»). Галочка без того, что я сам видел на экране, не считается."

need=$(grep -m1 '^ПУНКТОВ: *[0-9]' "$queue" | tr -cd '0-9')
[ -n "$need" ] || stop "Ход не закончен: в очереди нет строки «ПУНКТОВ: N» (сколько требований она поставила этой работе) и сверки с ними."
bad=$(grep -Ec '^- П[0-9]+ (нет|частично)' "$queue")
[ "$bad" -eq 0 ] || stop "Ход не закончен: в сверке $bad её требований стоят «нет» или «частично»: $(grep -E '^- П[0-9]+ (нет|частично)' "$queue" | cut -c1-120 | head -5 | tr '\n' ' '). Это работа: заведи на каждое пункт «- [ ]» и сделай."
have=$(grep -Eo '^- П[0-9]+ (да|ждёт её): .' "$queue" | grep -Eo 'П[0-9]+' | sort -u | wc -l | tr -d ' ')
[ "$have" -ge "$need" ] || stop "Ход не закончен: сверка с её требованиями неполна: строк «- П<n> да: ...» или «- П<n> ждёт её: ...» $have из $need."

folder=$(grep -m1 '^ПАПКА: .' "$queue" | cut -d' ' -f2)
if [ -n "$folder" ] && [ -d "$dir/$folder" ]; then
  newer=$(find "$dir/$folder" -maxdepth 1 -type f -newer "$queue" 2>/dev/null | head -3 | tr '\n' ' ')
  [ -z "$newer" ] || stop "Ход не закончен: файлы работы менялись после последней сверки ($newer). Пройди её требования заново по тому, что видно на экране, и сохрани очередь."
fi
exit 0
