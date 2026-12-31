import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Heading, Panel, Text, Verdict } from "@kit/index";
import { GameDialog } from "@kit/components/game-menu";
import { RuneFigure, RuneHollow, RuneLamps, RuneRow, RuneStone, RuneTray } from "@kit/components/rune-stones";
import { lineText } from "@/explain/texts";
import { gameBus } from "@/game/bus";
import type { Op } from "@/lessons/engine";
import { BEAT } from "@/lib/answerBeat";
import { riddleAt, showOnGate } from "@/lib/runeGate";
import { RUNE_LADDER, answersOfRune, cellsOfRune, comesTo, emptyFill, isRight, isWhole, type Brackets, type RuneCell, type RuneFill } from "@/lib/runePuzzles";

/**
 * the dialogue at the rune gate (src/lib/runePuzzles.ts): the figures of the riddle with hollows between them, and the stones to put in. a stone goes into the hollow that waits; a press on a
 * stone in its hollow takes it out. when everything stands the riddle is judged by itself: right, and the gate flares, a lamp catches fire and the next riddle comes by itself after the beat
 * (only the riddle that opens the gate waits for the button that goes on, so that the open gate is seen); wrong, and the child is
 * told what came out, and the stones fall back. the gate in the world shows every stone in the same moment.
 */

const say = (id: string, values: Record<string, string | number> = {}): string => lineText("castle/game", id, values);
const NAME: Record<Op, string> = { "+": "kind.addition", "−": "kind.subtraction", "·": "kind.multiplication", ":": "kind.division" };
const nameOf = (op: Op): string => lineText("castle/camp", NAME[op]);

/** the riddle as it reads with the brackets at a place, for the stone that puts them there */
const reads = (cells: readonly RuneCell[]): string =>
  cells
    .slice(0, cells.findIndex((c) => c.kind === "equals"))
    .map((c) => (c.kind === "sign" ? ` ${c.sign ?? "▢"} ` : c.kind === "equals" ? "=" : c.text))
    .join("");

export type RuneGateProps = {
  /** how many riddles are solved */
  solved: number;
  /** a riddle was solved: it is kept at once */
  onSolved: () => void;
  onClose: () => void;
};

export function RuneGate({ solved, onSolved, onClose }: RuneGateProps) {
  const { t } = useTranslation();
  // the riddle that is asked, and its number: it stays while its lamp catches fire, though `solved` has grown
  const [at, setAt] = useState(solved);
  const [puzzle, setPuzzle] = useState(() => riddleAt(solved));
  const [fill, setFill] = useState<RuneFill>(() => emptyFill(puzzle));
  const [mood, setMood] = useState<"ask" | "right" | "wrong">("ask");
  const [ready, setReady] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [told, setTold] = useState("");
  const [hint, setHint] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const nextButton = useRef<HTMLButtonElement>(null);

  useEffect(() => showOnGate(puzzle, solved, fill, mood), [puzzle, solved, fill, mood]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (ready) nextButton.current?.focus();
  }, [ready]);

  const holds = mood !== "ask";
  const first = fill.signs.findIndex((s) => s === null);
  const active = picked ?? (first >= 0 ? first : null);
  const opens = at + 1 === RUNE_LADDER.length;

  const judge = (next: RuneFill) => {
    setFill(next);
    setPicked(null);
    if (!isWhole(puzzle, next)) {
      gameBus.emit({ type: "rune", what: "place" });
      setTold("");
      return;
    }
    if (isRight(puzzle, next)) {
      gameBus.emit({ type: "rune", what: "lamp" });
      if (opens) gameBus.emit({ type: "rune", what: "open" });
      setMood("right");
      setTold(opens ? say("runes.open") : t("task.feedback.right"));
      onSolved();
      timer.current = window.setTimeout(() => (opens ? setReady(true) : goOn()), BEAT.right);
      return;
    }
    const came = comesTo(puzzle, next);
    gameBus.emit({ type: "rune", what: "fall" });
    setMood("wrong");
    setTold(came === null ? say("runes.none") : say("runes.wrong", { was: came, need: puzzle.result }));
    // what came out is read with the stones still in their places, and then they fall back
    timer.current = window.setTimeout(() => {
      setFill(emptyFill(puzzle));
      setMood("ask");
    }, BEAT.wrong * 2);
  };
  const put = (op: Op) => {
    if (holds || active === null) return;
    judge({ ...fill, signs: fill.signs.map((s, k) => (k === active ? op : s)) });
  };
  const press = (k: number) => {
    if (holds) return;
    if (fill.signs[k] !== null) {
      gameBus.emit({ type: "rune", what: "place" });
      setFill({ ...fill, signs: fill.signs.map((s, n) => (n === k ? null : s)) });
    }
    setPicked(k);
  };
  // (by the number of the riddle itself: the timer that calls it was set before `solved` grew)
  const goOn = () => {
    const next = riddleAt(at + 1);
    setAt(at + 1);
    setPuzzle(next);
    setFill(emptyFill(next));
    setMood("ask");
    setReady(false);
    setTold("");
    setHint(false);
  };

  const ask = puzzle.given ? "brackets" : puzzle.brackets.length > 0 ? "both" : puzzle.numbers.length > 2 ? "signs" : "one";
  const scripted = import.meta.env.DEV ? { "data-answer": JSON.stringify(answersOfRune(puzzle)[0]) } : {};
  return (
    <GameDialog side data-game="rune.dialog" data-level={puzzle.level} data-mood={mood} {...scripted} name={say("runes.title")} onClose={onClose} closeLabel={say("sign.close")}>
      <RuneLamps all={RUNE_LADDER.length} lit={Math.min(solved, RUNE_LADDER.length)} label={say("runes.lamps", { n: Math.min(solved, RUNE_LADDER.length), all: RUNE_LADDER.length })} />
      <Heading level={3} data-part="question">
        {say(`runes.ask.${ask}`)}
      </Heading>
      <RuneRow mood={mood} aria-label={say("runes.title")}>
        {cellsOfRune(puzzle, fill).map((cell, n) =>
          cell.kind === "sign" && !cell.fixed ? (
            <RuneHollow key={n} data-hollow={cell.at} active={!holds && active === cell.at} filled={cell.sign !== null} disabled={holds} aria-label={cell.sign ? nameOf(cell.sign) : say("runes.place")} onClick={() => press(cell.at)}>
              {cell.sign}
            </RuneHollow>
          ) : (
            <RuneFigure key={n}>{cell.kind === "equals" ? "=" : cell.kind === "sign" ? cell.sign : cell.text}</RuneFigure>
          ),
        )}
      </RuneRow>
      {puzzle.given ? null : (
        <RuneTray aria-label={say("runes.stones")}>
          {puzzle.signs.map((op) => (
            <RuneStone key={op} data-stone={op} disabled={holds || active === null} aria-label={nameOf(op)} onClick={() => put(op)}>
              {op}
            </RuneStone>
          ))}
        </RuneTray>
      )}
      {puzzle.brackets.length > 0 ? (
        <RuneTray aria-label={say("runes.brackets")}>
          {puzzle.brackets.map((place: Brackets) => (
            <RuneStone key={place.join()} wide data-brackets={place.join()} disabled={holds} aria-pressed={fill.brackets?.join() === place.join()} onClick={() => judge({ ...fill, brackets: place })}>
              {reads(cellsOfRune(puzzle, { ...fill, brackets: place }))}
            </RuneStone>
          ))}
        </RuneTray>
      ) : null}
      <Verdict good={mood === "right" ? true : undefined} aria-live="polite">
        {told}
      </Verdict>
      <Actions>
        {ready ? (
          <Button ref={nextButton} data-task="next" onClick={goOn}>
            {t("task.next")}
          </Button>
        ) : (
          <Button
            data-task="hint"
            variant="outline"
            disabled={holds}
            onClick={() => {
              gameBus.emit({ type: "training", what: "hint" });
              setHint(true);
            }}
          >
            {t("task.hint")}
          </Button>
        )}
      </Actions>
      {hint ? (
        <Panel tone="muted" data-part="hint">
          <Text kind="body" as="p">
            {say(`runes.hint.${puzzle.level}`, { need: puzzle.result })}
          </Text>
        </Panel>
      ) : null}
    </GameDialog>
  );
}
