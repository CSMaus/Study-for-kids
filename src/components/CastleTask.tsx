import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Caption, Heading, Text } from "@kit/index";
import { TaskPicture } from "@kit/components/task-picture";
import { AnswerPanel } from "@/components/AnswerPanel";
import { say } from "@/castle/plan/counter";
import { lineText, textsOf } from "@/explain/texts";
import { gameBus } from "@/game/bus";
import i18n from "@/i18n";
import type { TextRef } from "@/lessons/engine";
import { TASK_TEXTS, answerTask, hintTask, linesOf, startTask, type CastleTask as Task } from "@/lessons/topics/castle";
import { useAnswerBeat } from "@/lib/answerBeat";
import { storyChoices } from "@/lib/castleTasks";
import { browserSeed } from "@/lib/lessons";

/**
 * a task of the castle on the panel (src/lessons/topics/castle/): the story, the question, the answers to choose from, the hint, and what the child is told. the answer is chosen
 * on the one answer panel of the app (AnswerPanel, the same as a step of a training or a house), from the right number and the slips a child makes on it (storyChoices); the
 * right answer brings the button that builds the step (`data-castle="next"`, as the button of a step with no task). `proof` is the owner's view: the task is only read there, with
 * its hint and its answer, so that the words can be checked while the owner walks the series by the buttons.
 *
 * in development the wrapper carries the answer (`data-answer`) for the scripts that walk the series; a built page has none.
 */

export type CastleTaskProps = {
  task: Task;
  /** the step is opened: called by the button after the right answer */
  onOpen: () => void;
  /**
   * the right answer was given and the step is about to be built: the page lights up its place. given, the step is built by itself after the beat of the answer (29.12.2026), with no
   * button to press, and then the button that goes on to the next task comes (`onNext`); left out, the button that builds is shown
   */
  onCue?: () => void;
  /** the step stands and the child goes on to the next task */
  onNext?: () => void;
  proof?: boolean;
};

/** whether the file of the words of the reader's language has a line */
const hasLine = (id: string): boolean => Boolean(textsOf(TASK_TEXTS, i18n.language)?.lines[id]?.trim());
const words = (ref: TextRef): string => lineText(TASK_TEXTS, ref.id, ref.values ?? {});

export function CastleTask({ task, onOpen, onCue, onNext, proof = false }: CastleTaskProps) {
  const { t } = useTranslation();
  const [run, setRun] = useState(startTask);
  const beat = useAnswerBeat();
  // the order of the answers: a seed of its own each time the story is shown, so the place of the right one is never learnt
  const [choices] = useState(() => storyChoices(task, browserSeed()));
  const lines = linesOf(task, hasLine);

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
        <AnswerPanel
          choices={choices}
          solved={run.phase === "solved"}
          autoFocus={false}
          picked={beat.picked}
          onChoose={(input) => {
            // a press while an answer is held is no answer
            if (beat.busy()) return;
            // the number lights up at once, and what it does to the task comes after the beat (answerBeat.ts), as on a step of a house
            const after = answerTask(task, run, input);
            const right = after.phase === "solved";
            gameBus.emit({ type: "training", what: right ? "right" : "wrong" });
            // the place of the step lights up while the right answer is held, and then the step is built by itself
            if (right && onCue) {
              gameBus.emit({ type: "training", what: "cue" });
              onCue();
            }
            const apply = () => {
              setRun(after);
              if (!right || !onCue) return;
              gameBus.emit({ type: "training", what: "build" });
              onOpen();
            };
            beat.hold(input, right, apply, right && onCue !== undefined);
          }}
          next={onCue ? { label: t("task.next"), onClick: () => onNext?.(), data: { "data-castle": "on" } } : { label: say("castle.task.build"), onClick: onOpen, data: { "data-castle": "next" } }}
          hintLabel={t("task.hint")}
          onHint={() => setRun(hintTask)}
          feedback={run.feedback ? t(`task.feedback.${run.feedback}`) : ""}
          good={run.feedback === "right"}
          hintLevel={run.hintShown ? 1 : 0}
          hint={
            run.hintShown ? (
              <>
                <Text kind="body" as="p">
                  {words(lines.hint)}
                </Text>
                {/* the task drawn as squares, to be counted on */}
                <TaskPicture method={task.method} a={task.numbers.a} b={task.numbers.b} />
              </>
            ) : null
          }
        />
      )}
    </div>
  );
}
