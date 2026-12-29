import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Panel, Verdict } from "@kit/index";
import { AnswerChoice, AnswerChoices } from "@kit/components/answer-choices";
import type { Picked } from "@/lib/answerBeat";

/**
 * the one answer panel of the app: the buttons of the answers under the question, what the child is told, the button of the hint or the one that goes on, and the hint. a step of a
 * training or a house (StepForm of LessonPanel) and a story of the castle (CastleTask) are the same action, a question with a number for its answer, so both show this and differ
 * only in the frame round it (the owner, 23.12.2026: one action, one implementation). every answer is chosen, never typed: the keyboard of a phone breaks the page.
 */

export type AnswerPanelProps = {
  /** the numbers to choose from, the right one among them */
  choices: readonly number[];
  solved: boolean;
  /** whether the first answer takes the focus (a step after the child went on, not a page just opened) */
  autoFocus: boolean;
  /** an answer chosen, as the text of its number */
  onChoose: (input: string) => void;
  /** the button that goes on once the answer was right: its words, its call, and the data its scripts know it by */
  next: { label: string; onClick: () => void; data: Record<`data-${string}`, string> };
  /** the words of the button of the hint (the next level of it, while one is closed) */
  hintLabel: string;
  onHint: () => void;
  /** what the child is told of the last answer, and whether it was right */
  feedback: string;
  good: boolean;
  /** how many levels of the hint are open: each that opens is brought into view */
  hintLevel: number;
  /** what the open hint shows, or null while it is closed */
  hint: ReactNode;
  /**
   * the answer just pressed, while its beat lasts (src/lib/answerBeat.ts): its button is marked right or wrong, and neither the other numbers nor the hint can be pressed until
   * the answer is applied
   */
  picked?: Picked | null;
};

export function AnswerPanel({ choices, solved, autoFocus, onChoose, next, hintLabel, onHint, feedback, good, hintLevel, hint, picked = null }: AnswerPanelProps) {
  const { t } = useTranslation();
  // the answer chosen last: marked once it was right
  const [chosen, setChosen] = useState("");
  const nextButton = useRef<HTMLButtonElement>(null);
  // whether the key of entering is down, and whether "next" is waiting for it to come up before it takes the focus
  const held = useRef(false);
  const waiting = useRef(false);

  // the key that chose (Enter on a button of an answer) must be let go before "next" can take the focus, so that holding it down, or its repeat,
  // can never press "next" as well and skip a step
  useEffect(() => {
    const release = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Enter") return;
      held.current = false;
      if (waiting.current) {
        waiting.current = false;
        nextButton.current?.focus();
      }
    };
    window.addEventListener("keyup", release);
    return () => window.removeEventListener("keyup", release);
  }, []);

  useEffect(() => {
    if (!solved) return;
    if (held.current) waiting.current = true;
    else nextButton.current?.focus();
  }, [solved]);

  // the Enter that chose a button is held until it comes up (above)
  useEffect(() => {
    const press = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Enter") held.current = true;
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);

  // on a phone the hint opens under the buttons, below the edge of the screen: it is brought into view when it opens,
  // or the child presses the button and sees nothing happen
  const hintBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = hintBox.current;
    const hinted = hintLevel > 0;
    if (hinted && box && typeof box.scrollIntoView === "function") box.scrollIntoView({ block: "nearest" });
    // a new step starts from the top of the panel: the panel keeps the place the hint of the step before scrolled it to
    if (!hinted) for (let up = box?.parentElement ?? null; up; up = up.parentElement) if (up.scrollTop > 0) up.scrollTop = 0;
  }, [hintLevel]);

  return (
    <>
      {/* one of the numbers, under the question, never over the picture */}
      <AnswerChoices aria-label={t("task.answer")}>
        {choices.map((choice, i) => (
          <AnswerChoice
            key={choice}
            data-choice={choice}
            disabled={solved || picked !== null}
            autoFocus={autoFocus && i === 0}
            state={picked ? (String(choice) === picked.input ? (picked.right ? "right" : "wrong") : undefined) : solved && String(choice) === chosen ? "right" : undefined}
            onClick={() => {
              setChosen(String(choice));
              onChoose(String(choice));
            }}
          >
            {choice}
          </AnswerChoice>
        ))}
      </AnswerChoices>
      {/* what the child is told stands right under the numbers, over the button of the hint: on a phone (844 x 390) the panel is full by then, and under the button it was below the
          edge of the panel, seen only when scrolled to (26.12.2026, work A, run 5, Ф2) */}
      {/* while an answer is held for its beat, the words of the answer before it are put away: "not that number" never stands by a number just marked right */}
      <Verdict good={good && !picked ? true : undefined} aria-live="polite">
        {picked ? "" : feedback}
      </Verdict>
      <Actions>
        {solved ? (
          <Button
            ref={nextButton}
            {...next.data}
            onClick={next.onClick}
            onKeyDown={(event) => {
              if (event.repeat) event.preventDefault();
            }}
          >
            {next.label}
          </Button>
        ) : (
          <Button data-task="hint" variant="outline" disabled={picked !== null} onClick={onHint}>
            {hintLabel}
          </Button>
        )}
      </Actions>
      <div aria-live="polite" ref={hintBox}>
        {hint ? (
          <Panel tone="muted" data-part="hint">
            {hint}
          </Panel>
        ) : null}
      </div>
    </>
  );
}
