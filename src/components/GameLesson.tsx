import { useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Caption, Heading, Text } from "@kit/index";
import { StepForm, StepLines } from "@/components/LessonPanel";
import type { Lesson, LessonSpec, View } from "@/lessons/engine";
import { useLessonRunner } from "@/lib/useLessonRunner";
import { BuildCueContext } from "@/world/cueContext";

/**
 * a lesson in the dialogue of the game: a training of the camp (CampTraining). it is run by the runner of the page (useLessonRunner) and asked by its answer panel (StepForm), so it asks,
 * offers the answers and tells the slips as the page does; only the frame round it is the game's. a site of the village does not come here: its sign opens the page of its house.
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
  // the one runner and the one answer panel of a lesson, the page's own (LessonRun, LessonPanel): only the frame is the game's
  const { lesson, view, text, picked, coming, onAnswer, onHint, onNext } = useLessonRunner({ spec, occasion });
  // the panel of the next step takes the focus once the child has gone on
  const [advanced, setAdvanced] = useState(false);
  // the world in the frame is told what is about to be built, as on the page (LessonRun)
  const framed = (now: View, of: Lesson, task: ReactNode) => <BuildCueContext value={coming}>{frame(now, of, task)}</BuildCueContext>;

  if (view.phase === "finished") {
    return framed(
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

  const scripted = import.meta.env.DEV ? { "data-examples": lesson.ids.join("|"), "data-seed": lesson.seed } : {};
  return framed(
    view,
    lesson,
    // the keys pressed on the task are its own: the game's keys (W A S D, Space) do not hear them; Escape still goes to the game, which closes the dialogue
    <div
      data-slot="game-lesson"
      data-phase={view.phase}
      data-step={view.position.step}
      {...scripted}
      onKeyDown={(event) => event.key !== "Escape" && event.stopPropagation()}
      onKeyUp={(event) => event.key !== "Escape" && event.stopPropagation()}
    >
      <Caption data-part="progress">
        {view.part ? t("task.progress.house", { task: view.position.task, tasks: view.position.tasks, part: text(view.part) }) : t("task.progress.step", { step: view.position.step, steps: view.position.steps })}
      </Caption>
      {/* the line the page writes over its picture: the entry, the number as tens and ones, the way after a right answer. the dialogue has no picture of its own to write on */}
      <StepLines view={view} text={text} picked={picked} />
      <StepForm
        key={view.position.step}
        view={view}
        text={text}
        picked={picked}
        autoFocus={advanced}
        onSubmit={onAnswer}
        onHint={onHint}
        onNext={() => {
          setAdvanced(true);
          onNext();
        }}
      />
    </div>,
  );
}
