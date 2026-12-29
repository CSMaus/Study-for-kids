import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, StageSay, Text } from "@kit/index";
import { ExampleField, ExampleKey, ExampleKeys } from "@kit/components/example-pad";
import { DieIcon } from "@kit/components/die-icon";
import { SbChoice, SbChoices, SbGroup, SbMain, SbOpTab, SbPixels, SbRound, SbRow, SbSettings, SbSheet, SbSwitch, SceneToast, StepButton, StepDots, StepPill } from "@kit/components/sandbox-panel";
import { SIGN, writeExample, type Op } from "@/lib/example/example";
import { blocksOf, summaryOf, type RangeBlock, type Summary } from "@/lib/example/ranges";
import { TABS, answerShown, atEnd, chosenBlocks, chosenOps, tabOf, stepsOf, type Session } from "@/lib/example/session";
import { THINGS, type Things } from "@/lib/example/steps";
import { thumbOf, type Thumb } from "@/lib/example/thumb";
import { nameOf, wayById, waysFor } from "@/lib/example/ways";
import { lookMode } from "@/look/mode";
import { cssOf } from "@/world/palette";
import type { Look, Thing, Tone } from "@/world/example/scene";
import { FIRST } from "@/world/example/scene";

/** what the panel and the buttons of the steps ask the page to do */
export type ExampleMoves = {
  type: (text: string) => void;
  /** a key put at the cursor, and the sign before it taken away: from what the field holds then, so keys that come fast are all kept */
  append: (key: string) => void;
  erase: () => void;
  /** the sign after the cursor taken away (Delete) */
  eraseForward: () => void;
  /** the cursor put between two signs, or moved a step by the arrows */
  place: (at: number) => void;
  move: (by: number) => void;
  /** nothing ticked: the random example is of anything */
  resetChoice: () => void;
  submit: () => void;
  random: () => void;
  next: () => void;
  toEnd: () => void;
  again: () => void;
  other: () => void;
  chooseWay: (id: string) => void;
  chooseThings: (things: Things) => void;
  toggleBlock: (id: string) => void;
  toggleAll: (op: Op) => void;
  setRest: (rest: boolean) => void;
  /** the tab of the sheet whose tiles are shown; it chooses nothing */
  lookTab: (op: Op) => void;
  /** the check of an action on its tab: the random example is of it, or not */
  toggleOp: (op: Op) => void;
};

type PadKind = "digit" | "sign" | "erase" | "enter" | "left" | "right" | "clear";
/**
 * the keys of the pad, five in a row: the figures as on a telephone, the four signs, the arrows that move the cursor, the erasing, the clearing and "Показать" (the owner, 23.12.2026:
 * every sign there, so any example can be typed by hand, and the cursor can go to any figure)
 */
const PAD: readonly { key: string; kind: PadKind }[] = [
  ..."789".split("").map((key) => ({ key, kind: "digit" as const })),
  { key: SIGN.add, kind: "sign" },
  { key: "\u2190", kind: "left" },
  ..."456".split("").map((key) => ({ key, kind: "digit" as const })),
  { key: SIGN.sub, kind: "sign" },
  { key: "\u2192", kind: "right" },
  ..."123".split("").map((key) => ({ key, kind: "digit" as const })),
  { key: SIGN.mul, kind: "sign" },
  { key: "\u232b", kind: "erase" },
  { key: "0", kind: "digit" },
  { key: SIGN.div, kind: "sign" },
  { key: "C", kind: "clear" },
  { key: "=", kind: "enter" },
];

/** the keys of a keyboard that are kept in the field as they are typed: figures, the signs, a space */
const TYPED = /^[0-9+\-*/:xX\u0445\u0425\u00d7\u00f7\u2212\u00b7 ]$/;
/** a hold of the button "Дальше" this long goes to the answer */
export const HOLD_MS = 600;
/** how long the word that teaches the hold stays over the picture */
const TOAST_MS = 4200;

/** the pictures of the buttons: the die, the gear, the arrows of the steps */
const ICON = { gear: "\u2699\uFE0F", again: "\u27F2", next: "\u25B6", other: "\u21BB", close: "\u2715" } as const;


/** the line over the picture: the example, with its answer at the end, and what the step shows */
export function ExampleSay({ session }: { session: Session }) {
  const { t } = useTranslation();
  const steps = stepsOf(session);
  const step = steps[session.step];
  const ex = session.example;
  const answer = answerShown(session);
  let head = t("example.start");
  if (ex && answer) {
    const written = writeExample(ex);
    head = !atEnd(session) ? t("example.question", { ex: written }) : answer.rest > 0 ? t("example.equalsRest", { ex: written, answer: answer.value, rest: answer.rest }) : t("example.equals", { ex: written, answer: answer.value });
  }
  return (
    <StageSay aria-live="polite">
      <Text kind="heading2" as="p" data-part="example-line">
        {head}
      </Text>
      {step ? (
        <Text kind="body" as="p" data-part="step-line">
          {/* a way come to by a bridge first says why it is the same picture (the snow field to the floor of tiles) */}
          {session.bridge && session.step === 0 ? `${t(`example.say.${session.bridge.key}`, session.bridge.params ?? {})} ` : ""}
          {t(`example.say.${step.say.key}`, step.say.params ?? {})}
        </Text>
      ) : null}
    </StageSay>
  );
}

/**
 * the buttons of the steps over the picture, near what is shown (the owner, 23.12.2026: the child looks at the cubes, and the buttons were at the other end of the screen): back to
 * the start, the dots of the steps, and the big "next", which a hold takes to the answer. at the end the big button shows the example another way. the word about the hold comes once
 */
export function ExampleSteps({ session, moves }: { session: Session; moves: ExampleMoves }) {
  const { t } = useTranslation();
  const held = useRef<number | null>(null);
  const holdDone = useRef(false);
  const [toast, setToast] = useState(false);
  const ex = session.example;
  const way = session.wayId ? wayById(session.wayId) : undefined;
  const count = stepsOf(session).length;
  const ended = atEnd(session);
  const others = ex ? waysFor(ex).length > 1 : false;

  // once the steps have gone on (by the button, a touch of the picture or the space), the button stops breathing; the word about the hold comes once, after the first step on
  const [taught, setTaught] = useState({ next: false, hold: false });
  if (session.step > 0 && !taught.next) setTaught((was) => ({ ...was, next: true }));
  if (session.step === 1 && !taught.hold) {
    setTaught((was) => ({ ...was, hold: true }));
    setToast(true);
  }
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(false), TOAST_MS);
    return () => window.clearTimeout(id);
  }, [toast]);
  useEffect(() => () => {
    if (held.current !== null) window.clearTimeout(held.current);
  }, []);

  if (!ex || !way) return null;
  const stopHold = () => {
    if (held.current !== null) window.clearTimeout(held.current);
    held.current = null;
  };
  return (
    <>
      {toast ? <SceneToast>{t("example.holdTip")}</SceneToast> : null}
      <StepPill step={session.step + 1} count={count} aria-label={t("example.stepsLabel")}>
        {ended && !others ? null : <StepButton kind="again" icon={ICON.again} aria-label={t("example.again")} title={t("example.again")} onClick={moves.again} />}
        {ended ? null : (
          <span role="img" aria-label={t("example.step", { n: session.step + 1, m: count })}>
            <StepDots step={session.step} count={count} />
          </span>
        )}
        {!ended ? (
          <StepButton
            kind="next"
            icon={ICON.next}
            pulse={!taught.next}
            onPointerDown={() => {
              holdDone.current = false;
              stopHold();
              held.current = window.setTimeout(() => {
                holdDone.current = true;
                moves.toEnd();
              }, HOLD_MS);
            }}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => {
              if (holdDone.current) holdDone.current = false;
              else moves.next();
            }}
          >
            {t("example.next")}
          </StepButton>
        ) : others ? (
          <StepButton kind="next" icon={ICON.other} onClick={moves.other}>
            {t("example.other")}
          </StepButton>
        ) : (
          <StepButton kind="next" icon={ICON.again} onClick={moves.again}>
            {t("example.again")}
          </StepButton>
        )}
      </StepPill>
    </>
  );
}

/* ---------- the pictures of the cards and of the things ---------- */

/** a flat picture as squares with their colours */
function Pixels({ thumb }: { thumb: Thumb }) {
  return <SbPixels width={thumb.width} height={thumb.height} squares={thumb.squares.map((s) => ({ x: s.x, y: s.y, w: s.w, h: s.h, fill: cssOf(s.colour), faint: s.faint, soft: s.soft && lookMode() === "new" }))} />;
}

/** what each set of things counts with, drawn as one of them */
const THING_LOOK: Readonly<Record<Things, { look: Look; tone: Tone }>> = {
  blocks: { look: "cube", tone: "a" },
  bunnies: { look: "bunny", tone: "a" },
  cats: { look: "cat", tone: "b" },
  apples: { look: "apple", tone: "a" },
};
const thingThumb = (things: Things): Thumb => {
  const { look, tone } = THING_LOOK[things];
  const one: Thing = { id: "one", look, tone, at: [0, FIRST, 0] };
  return thumbOf([one]);
};
const THING_THUMBS: Readonly<Record<Things, Thumb>> = Object.fromEntries(THINGS.map((id) => [id, thingThumb(id)])) as Record<Things, Thumb>;

/* ---------- the short line of what the random example is drawn from ---------- */

type T = (key: string, params?: Record<string, unknown>) => string;

/** the words of a bound in the short line, as a child reads them: "ответ до 20", "из чисел от 11 до 20", "на 2-5" */
function boundWords(t: T, op: Op, lo: number, hi: number): string {
  if (op === "add" || op === "sub") return lo <= 1 ? t(`example.summary.${op}`, { n: hi }) : t(`example.summary.${op}Span`, { lo, hi });
  return lo === hi ? t("example.summary.table", { n: lo }) : t("example.summary.tables", { lo, hi });
}

/** "+ ответ до 20; − из чисел до 20; · на 2-5, большие": each action chosen by its sign, in a child's words; "Любые примеры" when nothing is chosen (the owner, 23.12.2026) */
function summaryText(t: T, list: readonly Summary[]): string {
  if (list.length === 0) return t("example.summary.any");
  return list
    .map((s) => {
      const runs = s.runs.map((r) => boundWords(t, s.op, r.lo, r.hi));
      if (s.long) runs.push(t("example.summary.big"));
      return `${signOf(t, s.op)} ${runs.join(", ")}`;
    })
    .join("; ");
}

/** the sign of an action as the language writes it: division is ":" in Russian and French, "÷" in English and Korean (the owner, 23.12.2026) */
const signOf = (t: T, op: Op): string => (op === "div" ? t("example.ranges.divSign") : SIGN[op]);

/**
 * what a tile of a block says: only what is chosen, short and large ("· 2", ": 3", "до 10", "11" and "20" with a short dash between), under the question over the tiles ("На что умножаем?"); no example on it, as a
 * child took an example on a tile for the very example to be given (the owner, 23.12.2026). the big numbers alone carry a small sample, the word means nothing without it
 */
function tileText(t: T, block: RangeBlock): { big: string; small?: string } {
  if (block.long) return { big: t("example.ranges.tile.big"), small: block.op === "mul" ? `23 ${SIGN.mul} 4` : `72 ${signOf(t, "div")} 3` };
  if (block.op === "mul" || block.op === "div") return { big: `${signOf(t, block.op)} ${block.lo}` };
  return { big: block.lo <= 1 ? t("example.ranges.tile.upTo", { n: block.hi }) : `${block.lo}\u2013${block.hi}` };
}

/** a tile of a block: what is chosen, large; the sample of the big numbers small under it */
function BlockTile({ block, ask, pressed, onClick }: { block: RangeBlock; ask: string; pressed: boolean; onClick: () => void }) {
  const { t } = useTranslation();
  const { big, small } = tileText(t, block);
  return (
    <SbChoice kind="tile" pressed={pressed} data-long={block.long ? "" : undefined} aria-label={`${ask} ${big}${small ? ` (${small})` : ""}`} onClick={onClick}>
      <span data-part="tile-big">{big}</span>
      {small ? <span data-part="tile-small">{small}</span> : null}
    </SbChoice>
  );
}

/**
 * the sheet of what the random example is drawn from, rising from the foot of the panel: the four actions, each lit when something of it is chosen (several at once), and the tiles
 * of the one looked at; "Все примеры на …" for that action, the remainder for division, and "Сбросить выбор", after which the random example is of anything (the owner, 23.12.2026)
 */
function RangesSheet({ session, moves, onDone }: { session: Session; moves: ExampleMoves; onDone: () => void }) {
  const { t } = useTranslation();
  // the tab looked at is the session's, so the sheet opens on it again; addition and subtraction share a tab and its tiles (the bounds of addition stand for both)
  const tab = tabOf(session.op);
  const op = tab[0];
  const key = tab.length > 1 ? "addSub" : op;
  const blocks = blocksOf(op);
  const chosen = chosenOps(session);
  // the tiles of a tab with no check on are shown unlit: what is lit is what is drawn
  const lit = (id: string) => tab.some((o) => chosen.includes(o)) && session.ticked.includes(id);
  const all = blocks.every((b) => lit(b.id));
  return (
    <SbSheet open label={t("example.settings")} data-sheet="ranges">
      <SbGroup name={t("example.settings")} hideName>
        <SbChoices kind="ops">
          {TABS.map((ops) => (
            <SbOpTab
              key={ops.join("")}
              looked={ops[0] === op}
              label={ops.length > 1 ? t("example.ranges.ops.addSub") : t(`example.ranges.ops.${ops[0]}`)}
              onLook={() => moves.lookTab(ops[0])}
              actions={ops.map((id) => ({
                id,
                // a large sign and a short word that is never broken ("Subtractio n" was, 23.12.2026)
                sign: signOf(t, id),
                word: t(`example.ranges.short.${id}`),
                label: t("example.ranges.check", { op: t(`example.ranges.ops.${id}`) }),
                on: chosen.includes(id),
                onToggle: () => moves.toggleOp(id),
              }))}
            />
          ))}
          <SbChoice kind="tile" data-reset="" aria-label={t("example.ranges.reset")} onClick={moves.resetChoice}>
            <span data-part="tile-big">{"\u21BA"}</span>
            <span data-part="tile-small">{t("example.ranges.reset")}</span>
          </SbChoice>
        </SbChoices>
      </SbGroup>
      {/* over the tiles the question they answer, in a child's words: "На что умножаем?" */}
      <SbGroup name={t(`example.ranges.ask.${key}`)} data-ask="">
        <SbChoices kind="tiles">
          {blocks.map((b) => (
            <BlockTile key={b.id} block={b} ask={t(`example.ranges.ask.${key}`)} pressed={lit(b.id)} onClick={() => moves.toggleBlock(b.id)} />
          ))}
        </SbChoices>
      </SbGroup>
      <SbRow>
        <SbSwitch on={all} onClick={() => moves.toggleAll(op)}>
          {t(`example.ranges.allOf.${key}`)}
        </SbSwitch>
        {op === "div" ? (
          <SbSwitch on={session.rest} onClick={() => moves.setRest(!session.rest)}>
            <span data-part="switch-words">
              {t("example.ranges.rest")}
              <small data-part="switch-example">{t("example.ranges.restExample")}</small>
            </span>
          </SbSwitch>
        ) : null}
        {/* "Готово" in the same row, so the sheet fits a phone held across without scrolling */}
        <SbMain onClick={onDone}>{t("example.done")}</SbMain>
      </SbRow>
    </SbSheet>
  );
}

/**
 * the panel of the tab "Пример" (the plan of the owner of 23.12.2026, .local/sandbox-panel.md): the field with "Показать" and the die; the ways that fit the example as cards with a
 * picture of each, the chosen one lit; what to show it with as four pictures; and one row that opens what the random example is drawn from. the field is typed on a keyboard, or on
 * the pad of figures on a screen that is touched, which opens over the panel and never over the picture
 */
export function ExamplePanel({ session, moves, onPractice }: { session: Session; moves: ExampleMoves; onPractice?: () => void }) {
  const { t } = useTranslation();
  const [sheet, setSheet] = useState<"none" | "pad" | "ranges">("none");
  const ex = session.example;
  const way = session.wayId ? wayById(session.wayId) : undefined;
  const fitting = useMemo(() => (ex ? waysFor(ex) : []), [ex]);
  // the picture of each way: how its last step looks for this example
  const pictures = useMemo(() => new Map(fitting.map((w) => [w.id, thumbOf(w.steps(ex as NonNullable<typeof ex>, w.things ? session.things : "blocks").at(-1)?.things ?? [], w.id)])), [fitting, ex, session.things]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Enter" || e.key === "=") {
      e.preventDefault();
      moves.submit();
    } else if (e.key === "Backspace") {
      e.preventDefault();
      moves.erase();
    } else if (e.key === "Delete") {
      e.preventDefault();
      moves.eraseForward();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      moves.move(e.key === "ArrowLeft" ? -1 : 1);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      moves.place(e.key === "Home" ? 0 : session.text.length);
    } else if (e.key === "Escape") {
      // the field is cleared, and the page is not left: the escape of the page is heard everywhere but here
      e.preventDefault();
      e.stopPropagation();
      moves.type("");
    } else if (TYPED.test(e.key)) {
      e.preventDefault();
      // a space is kept, but the page does not take it for "next" while the field is typed in
      e.stopPropagation();
      moves.append(e.key);
    }
  };
  // the keyboard of a computer types into the example wherever the focus is, not only while the field has it (the owner, 23.12.2026: after a press of our pad or anywhere else
  // on the page the keys typed nothing). a figure, a sign, the erasing and Enter go to the field and give it the focus; a space, the arrows and Escape keep their own meaning on
  // the page, and the sheet of the random examples, while it is open, keeps its keys
  const keyRef = useRef(onKeyDown);
  useEffect(() => {
    keyRef.current = onKeyDown;
  });
  const ranges = sheet === "ranges";
  const pad = sheet === "pad";
  useEffect(() => {
    if (ranges) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest('[data-part="field"], input, textarea, select, [contenteditable="true"]')) return;
      const typed = e.key !== " " && TYPED.test(e.key);
      const enter = e.key === "Enter" && !target?.closest("button, a, [role=button], [role=checkbox], [role=switch]");
      if (!typed && !enter && e.key !== "Backspace" && e.key !== "Delete") return;
      // the field seen: the one of the pad while it is open, else the one of the panel
      const seen = [...document.querySelectorAll<HTMLElement>('[data-slot="example-pad"][data-part="field"]')].find((f) => f.getClientRects().length > 0);
      seen?.focus({ preventScroll: true });
      keyRef.current(e as unknown as KeyboardEvent<HTMLDivElement>);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ranges]);
  const key = (k: string, kind: PadKind) => {
    if (kind === "erase") moves.erase();
    else if (kind === "left") moves.move(-1);
    else if (kind === "right") moves.move(1);
    else if (kind === "clear") moves.type("");
    else if (kind === "enter") {
      moves.submit();
      setSheet("none");
    } else moves.append(k);
  };
  const field = (
    <ExampleField
      text={session.text}
      cursor={session.cursor}
      placeholder={t("example.fieldShort")}
      roomy={pad}
      wrongAt={session.fault?.at}
      wrongLength={session.fault?.length}
      aria-label={`${t("example.field")}: ${session.text}`}
      aria-describedby={session.fault ? "example-fault" : undefined}
      onKeyDown={onKeyDown}
      onPlace={moves.place}
      onClick={() => {
        // the pad opens on any press of the field, by a finger or by the mouse: an example is typed on our own keys (the owner did not see the pad, 23.12.2026, when it opened
        // only on a press the browser told as a touch); a keyboard still types into the field that has the focus. on the click, when the finger is lifted, not when it comes
        // down: else the pad rose under the finger and its key "7" took the lift as its own press (a "7" was typed by a mere touch of the field, found 23.12.2026)
        setSheet("pad");
      }}
    />
  );
  const fault = session.fault ? (
    <Text kind="caption" as="p" id="example-fault" data-part="fault" role="status">
      {t(`example.faults.${session.fault.fault}`)}
    </Text>
  ) : null;

  return (
    <>
      {/* one field, the same with the pad open and shut: it stays where it was pressed, and only what stands beside and under it changes (with a second field in a sheet the
          first press moved the field from under the finger, 27.12.2026). the pad has its own "Показать", so the leaf and the die give the field their room while it is open */}
      <SbRow>
        {field}
        {pad ? (
          <SbRound icon={ICON.close} caption={t("example.close")} aria-label={t("example.close")} onClick={() => setSheet("none")} />
        ) : (
          <>
            <SbMain onClick={moves.submit}>{t("example.show")}</SbMain>
            <SbRound icon={<DieIcon />} caption={t("example.dice")} aria-label={t("example.random")} onClick={moves.random} />
          </>
        )}
      </SbRow>
      {fault}
      {/* the child solves examples of the same ranges, by the buttons of the houses (the owner, 26.12.2026) */}
      {pad ? null : onPractice ? (
        <Actions>
          <Button data-practice="start" onClick={onPractice}>
            {t("example.practice.start")}
          </Button>
        </Actions>
      ) : null}
      {!pad && ex && way ? (
        <SbGroup name={t("example.waysTitle")}>
          <SbChoices kind="cards">
            {fitting.map((w) => (
              <SbChoice key={w.id} kind="card" pressed={w.id === way.id} picture={<Pixels thumb={pictures.get(w.id) as Thumb} />} onClick={() => moves.chooseWay(w.id)}>
                {t(`example.ways.${nameOf(w, ex)}`)}
              </SbChoice>
            ))}
          </SbChoices>
        </SbGroup>
      ) : null}
      {!pad && ex && way?.things ? (
        <SbGroup name={t("example.thingsShort")} inline>
          <SbChoices kind="icons">
            {THINGS.map((id) => (
              <SbChoice key={id} kind="icon" pressed={id === session.things} aria-label={t(`example.things.${id}`)} picture={<Pixels thumb={THING_THUMBS[id]} />} onClick={() => moves.chooseThings(id)}>
                {t(`example.thingIcons.${id}`)}
              </SbChoice>
            ))}
          </SbChoices>
        </SbGroup>
      ) : null}
      {pad ? null : <SbSettings icon={ICON.gear} title={t("example.settings")} summary={summaryText(t, summaryOf(chosenBlocks(session)))} aria-haspopup="dialog" onClick={() => setSheet("ranges")} />}
      {sheet === "ranges" ? <RangesSheet session={session} moves={moves} onDone={() => setSheet("none")} /> : null}
      <SbSheet open={pad} label={t("example.pad.label")} data-sheet="pad">
        <ExampleKeys open aria-label={t("example.pad.label")}>
          {PAD.map((p) => (
            <ExampleKey
              key={p.key}
              kind={p.kind}
              // a press of our key keeps the focus in the field, so the keyboard of a computer goes on typing there
              onMouseDown={(e) => e.preventDefault()}
              aria-label={p.kind === "digit" || p.kind === "sign" ? undefined : t(`example.pad.${p.kind}`)} onClick={() => key(p.key === SIGN.div ? signOf(t, "div") : p.key, p.kind)}>
              {p.kind === "enter" ? t("example.show") : p.key === SIGN.div ? signOf(t, "div") : p.key}
            </ExampleKey>
          ))}
        </ExampleKeys>
      </SbSheet>
    </>
  );
}
