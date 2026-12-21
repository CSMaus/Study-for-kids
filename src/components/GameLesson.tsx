import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Caption, Heading, Input, Text, Verdict } from "@kit/index";
import { lineText } from "@/explain/texts";
import { askHint, entryText, keep, learn, next, resume, submit, viewOf } from "@/lessons/engine";
import type { Lesson, LessonSpec, Run, TextRef, View } from "@/lessons/engine";
import { browserSeed, storeAccount, storeProgress, storedAccount, storedProgress, today } from "@/lib/lessons";

/**
 * a house of the village built in the dialogue of the game (the hero stands at the sign of a site): the same lesson the page of the house runs (components/LessonRun.tsx), led by the same
 * engine and kept under the same name, so a house begun here goes on there and the other way round. only the showing differs: one task at a time, the condition, the question, the small
 * window of the answer, the hint, and "next". when the last task is answered the house is in the record, and `onDone` is the button that goes back to the world to see it.
 */
export type GameLessonProps = {
  spec: LessonSpec;
  occasion: string;
  onDone: () => void;
  doneLabel: string;
  /** what the end says, when it is not the end of a house (a training of the camp): its title and its line */
  done?: { title: string; text: string };
  /**
   * what stands round the task: given the view of the lesson (which step is on, the picture of the house as it is built, the end with its examples) and the task itself, it gives the
   * whole of what is shown: the picture of the building behind, and the dialogue with the task in it. the picture is the heart of the lesson (it shows how many blocks are put and why),
   * so the task is never shown without it
   */
  frame: (view: View, lesson: Lesson, task: ReactNode) => ReactNode;
};

export function GameLesson({ spec, occasion, onDone, doneLabel, done, frame }: GameLessonProps) {
  const { t } = useTranslation();
  const [state, setState] = useState<{ lesson: Lesson; run: Run }>(() => resume(storedProgress(), occasion, spec, { freshSeed: browserSeed(), account: storedAccount() }));
  const { lesson, run } = state;
  const [value, setValue] = useState("");
  const [attempts, setAttempts] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const view = viewOf(lesson, run);
  const solved = view.phase === "solved";
  const step = view.phase === "finished" ? -1 : view.position.step;

  const go = (updated: Run) => {
    storeProgress(keep(storedProgress(), occasion, lesson, updated, today()));
    if (updated.phase === "finished" && run.phase !== "finished") storeAccount(learn(storedAccount(), lesson, updated));
    setState({ lesson, run: updated });
  };
  const text = (ref: TextRef) => lineText(spec.id, ref.id, ref.values);

  // a new task begins with an empty field that has the focus; after a wrong answer the typed text is selected
  useEffect(() => {
    field.current?.focus();
  }, [step]);
  useEffect(() => {
    if (attempts > 0 && !solved) field.current?.select();
  }, [attempts, solved]);

  if (view.phase === "finished") {
    return frame(
      view,
      lesson,
      <div data-slot="game-lesson" data-phase="finished">
        <Heading level={3}>{done?.title ?? t("task.done.house.title")}</Heading>
        <Text kind="body" as="p">
          {done?.text ?? t("task.done.house.text")}
        </Text>
        <Actions>
          <Button data-game="lesson.done" autoFocus onClick={onDone}>
            {doneLabel}
          </Button>
        </Actions>
      </div>,
    );
  }

  const answer = () => {
    setAttempts((n) => n + 1);
    go(submit(lesson, run, value));
  };
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    // the keys typed into the field are the field's own: the game's keys (W A S D, Esc) do not hear them
    event.stopPropagation();
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (!event.repeat) answer();
  };
  const scripted = import.meta.env.DEV ? { "data-examples": lesson.ids.join("|"), "data-seed": lesson.seed } : {};
  return frame(
    view,
    lesson,
    <div data-slot="game-lesson" data-phase={view.phase} data-step={view.position.step} {...scripted}>
      <Caption data-part="progress">
        {view.part ? t("task.progress.house", { task: view.position.task, tasks: view.position.tasks, part: text(view.part) }) : t("task.progress.step", { step: view.position.step, steps: view.position.steps })}
      </Caption>
      <Text kind="body" as="p" data-part="condition">
        {text(view.condition)}
      </Text>
      <Heading level={3} data-part="question">
        {text(view.question)}
      </Heading>
      <div data-part="answer-row">
        {view.entry ? (
          <Text kind="body" as="span" data-part="entry">
            {entryText(view.entry)}
          </Text>
        ) : null}
        <Input
          ref={field}
          name="answer"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={onKey}
          onKeyUp={(event) => event.stopPropagation()}
          disabled={solved}
          inputMode="numeric"
          autoComplete="off"
          aria-label={t("task.answer")}
        />
        {solved ? (
          <Button data-task="next" autoFocus onClick={() => (setValue(""), go(next(lesson, run)))}>
            {t("task.next")}
          </Button>
        ) : (
          <>
            <Button data-task="submit" onClick={answer}>
              {t("task.submit")}
            </Button>
            <Button data-task="hint" variant="outline" onClick={() => go(askHint(lesson, run))}>
              {t("task.hint")}
            </Button>
          </>
        )}
      </div>
      <Verdict good={view.feedback === "right" ? true : undefined} aria-live="polite">
        {view.feedback ? t(`task.feedback.${view.feedback}`) : ""}
      </Verdict>
      {view.summary && solved ? (
        <Caption data-part="summary">{text(view.summary)}</Caption>
      ) : null}
      {view.hint ? (
        <Caption data-part="hint" aria-live="polite">
          {text(view.hint.text)}
        </Caption>
      ) : null}
    </div>,
  );
}
