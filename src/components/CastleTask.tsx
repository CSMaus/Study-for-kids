import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Caption, Heading, Input, Panel, Text, Verdict } from "@kit/index";
import { TaskPicture } from "@kit/components/task-picture";
import { say } from "@/castle/plan/counter";
import { lineText, textsOf } from "@/explain/texts";
import i18n from "@/i18n";
import type { TextRef } from "@/lessons/engine";
import { TASK_TEXTS, answerTask, hintTask, linesOf, startTask, type CastleTask as Task } from "@/lessons/topics/castle";

/**
 * a task of the castle on the panel (src/lessons/topics/castle/): the story, the question, the field of the answer, the hint, and what the child is told. the right answer brings the
 * button that builds the step (`data-castle="next"`, as the button of a step with no task). `proof` is the owner's view: the task is only read there, with its hint and its answer, so
 * that the words can be checked while the owner walks the series by the buttons.
 *
 * in development the wrapper carries the answer (`data-answer`) for the scripts that walk the series; a built page has none.
 */

export type CastleTaskProps = {
  task: Task;
  /** the step is opened: called by the button after the right answer */
  onOpen: () => void;
  proof?: boolean;
};

/** whether the file of the words of the reader's language has a line */
const hasLine = (id: string): boolean => Boolean(textsOf(TASK_TEXTS, i18n.language)?.lines[id]?.trim());
const words = (ref: TextRef): string => lineText(TASK_TEXTS, ref.id, ref.values ?? {});

export function CastleTask({ task, onOpen, proof = false }: CastleTaskProps) {
  const { t } = useTranslation();
  const [run, setRun] = useState(startTask);
  const [value, setValue] = useState("");
  const [attempts, setAttempts] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const lines = linesOf(task, hasLine);
  const solved = run.phase === "solved";

  // after a wrong answer the typed text is selected, so the next try writes over it
  useEffect(() => {
    if (attempts > 0 && !solved) field.current?.select();
  }, [attempts, solved]);

  const answer = () => {
    setAttempts((n) => n + 1);
    setRun((now) => answerTask(task, now, value));
  };
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    // the keys typed into the field are the field's own: the game's keys (W A S D, Esc) do not hear them
    event.stopPropagation();
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (!event.repeat) answer();
  };

  const scripted = import.meta.env.DEV ? { "data-answer": task.answer } : {};
  return (
    <div data-slot="castle-task" data-task-key={task.key} data-phase={proof ? "proof" : run.phase} {...scripted}>
      <Text kind="body" as="p" data-part="story">
        {words(lines.story)}
      </Text>
      <Heading level={3} data-part="question">
        {words(lines.ask)}
      </Heading>
      {proof ? (
        <>
          <Caption data-part="hint">{words(lines.hint)}</Caption>
          <Caption data-part="answer">{say("castle.task.answer", { n: task.answer })}</Caption>
        </>
      ) : (
        <>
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
          <Actions>
            {solved ? (
              <Button data-castle="next" autoFocus onClick={onOpen}>
                {say("castle.task.build")}
              </Button>
            ) : (
              <>
                <Button data-task="submit" onClick={answer}>
                  {t("task.submit")}
                </Button>
                <Button data-task="hint" variant="outline" onClick={() => setRun(hintTask)}>
                  {t("task.hint")}
                </Button>
              </>
            )}
          </Actions>
          <Verdict good={run.feedback === "right" ? true : undefined} aria-live="polite">
            {run.feedback ? t(`task.feedback.${run.feedback}`) : ""}
          </Verdict>
          <div aria-live="polite">
            {run.hintShown ? (
              <Panel tone="muted" data-part="hint">
                <Text kind="body" as="p">
                  {words(lines.hint)}
                </Text>
                {/* the task drawn as squares, to be counted on */}
                <TaskPicture method={task.method} a={task.numbers.a} b={task.numbers.b} />
              </Panel>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
