import type { ReactNode } from "react";
import { Stage, StageSay, StageTitle } from "@kit/index";
import { LessonPanel, StepLines } from "@/components/LessonPanel";
import { WorldFrame } from "@/components/WorldFrame";
import { occasionKey } from "@/lessons/engine";
import type { FinishedView, Lesson, LessonSpec, View } from "@/lessons/engine";
import { browserSeed } from "@/lib/lessons";
import { useLessonRunner } from "@/lib/useLessonRunner";
import { BuildCueContext } from "@/world/cueContext";

/** what the world of a lesson's page is told beside the view: the lesson as it is now (a slip in a house may have replaced its example), the answers given and the new beginnings on this page */
export type WorldMoment = { lesson: Lesson; answers: number; restarts: number };

export type LessonRunProps = {
  /** the lesson or the house, as its topic describes it */
  spec: LessonSpec;
  /** the name this occasion is kept under, from `occasionKey`: the same name gives the same place after a reload */
  occasion: string;
  /** the title of the page, the one heading of the first level, hidden from the eye and read by a screen reader. a page that has its own does not pass it */
  title?: string;
  /** the seed of the address, when it has one: the same seed gives the same examples on any device */
  seed?: number;
  /** the examples of the address, as the names of `decodeTasks`, in place of a seed: the lesson is made of exactly these (the homework by a link) */
  tasks?: readonly string[];
  /** the world's picture for what is on: the view says which thing of the lesson is in hand and what is drawn; the moment, the lesson and how many answers and new beginnings there were */
  renderWorld?: (view: View, moment: WorldMoment) => ReactNode;
  /**
   * what stands beside "Сначала" when the lesson or the house is over: the way to the house, back to the village.
   * given what the lesson was (its seed and its examples, each with the part it built and the mark of the hint),
   * for the page of the end of a house and the code of its result
   */
  finish?: ReactNode | ((finished: FinishedView) => ReactNode);
  /** what stands in the top line of the panel beside the way to the topic, on every step and not at the end */
  aside?: ReactNode;
  /** where a new seed comes from; the browser's own unless a test says otherwise */
  freshSeed?: () => number;
};

/**
 * a lesson or a house on the page: the world, the line over its picture and the panel of the task, led by the
 * engine. the child's place is kept in the browser after every action, so a reload goes on from the same step with
 * the same examples. the account of examples (what this device has seen) weighs the examples of a new lesson that has
 * no seed or list in its address, and is added to when a lesson is finished.
 */
export function LessonRun(props: LessonRunProps) {
  // a different occasion, seed or list is a different lesson: it starts afresh, with a state of its own
  return <Runner key={`${occasionKey(props.occasion, props.seed)}|${props.tasks?.join(",") ?? ""}`} {...props} />;
}

function Runner({ spec, occasion, title, seed, tasks, renderWorld, finish, aside, freshSeed = browserSeed }: LessonRunProps) {
  // the one runner of a lesson, shared with the dialogue of the game (GameLesson)
  const { lesson, view, text, picked, coming, onAnswer, onHint, onNext, onRestart, answers, restarts } = useLessonRunner({ spec, occasion, seed, tasks, freshSeed });

  // the lines of the step over the picture, the same the dialogue of the game writes over its task
  const overlay =
    view.phase === "finished" ? null : (
      <StageSay aria-live="polite">
        <StepLines view={view} text={text} picked={picked} />
      </StageSay>
    );

  return (
    <Stage>
      {title ? <StageTitle>{title}</StageTitle> : null}
      <WorldFrame overlay={overlay}>
        <BuildCueContext value={coming}>{renderWorld?.(view, { lesson, answers, restarts })}</BuildCueContext>
      </WorldFrame>
      <LessonPanel
        view={view}
        text={text}
        picked={picked}
        onSubmit={onAnswer}
        onHint={onHint}
        onNext={onNext}
        onRestart={onRestart}
        aside={aside}
        finish={typeof finish === "function" ? (view.phase === "finished" ? finish(view) : null) : finish}
        walk={import.meta.env.DEV ? { examples: lesson.ids.join("|"), seed: lesson.seed } : undefined}
      />
    </Stage>
  );
}
