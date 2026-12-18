import { useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Caption, Stage, StageSay, StageTitle, Text } from "@kit/index";
import { LessonPanel } from "@/components/LessonPanel";
import { WorldFrame } from "@/components/WorldFrame";
import { lineText } from "@/explain/texts";
import { askHint, entryText, exprText, forget, freshLesson, keep, learn, next, occasionKey, resume, start, submit, viewOf } from "@/lessons/engine";
import type { FinishedView, Lesson, LessonSpec, Run, TextRef, View } from "@/lessons/engine";
import { browserSeed, storeAccount, storeProgress, storedAccount, storedProgress, today } from "@/lib/lessons";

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
  /** the world's picture for what is on: the view says which thing of the lesson is in hand and what is drawn */
  renderWorld?: (view: View) => ReactNode;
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
  // the page follows the language of the reader: the lines of the lesson are read in it
  const { t } = useTranslation();
  const [state, setState] = useState<{ lesson: Lesson; run: Run }>(() => resume(storedProgress(), occasion, spec, { seed, tasks, freshSeed: freshSeed(), account: storedAccount() }));
  const { lesson, run } = state;

  /** a new run of the same lesson becomes the state and is kept; a lesson that has just ended is added to the account of examples */
  const go = (updated: Run) => {
    storeProgress(keep(storedProgress(), occasion, lesson, updated, today()));
    if (updated.phase === "finished" && run.phase !== "finished") storeAccount(learn(storedAccount(), lesson, updated));
    setState({ lesson, run: updated });
  };

  const restart = () => {
    const fresh = freshLesson(spec, { seed, tasks, freshSeed: freshSeed(), account: storedAccount() });
    const begun = start(fresh);
    storeProgress(keep(forget(storedProgress(), occasion), occasion, fresh, begun));
    setState({ lesson: fresh, run: begun });
  };

  const text = (ref: TextRef) => lineText(spec.id, ref.id, ref.values);
  const view = viewOf(lesson, run);

  // the entry is the example whose result the child types: the mark in it is the number asked for, and the number once it is answered
  // the line of the way of working is not said a second time when it is the entry with the number in place of the mark (the pairs to ten: 7 + 3 = 10)
  const entryLine = view.phase === "finished" ? "" : view.entry ? entryText(view.entry) : text(view.record);
  const summaryLine = view.phase !== "finished" && view.summary ? text(view.summary) : "";
  const repeated = summaryLine.trim() !== "" && summaryLine.trim() === entryLine.trim();
  const overlay =
    view.phase === "finished" ? null : (
      <StageSay aria-live="polite">
        <Text kind="heading2" as="p" data-part="entry">
          {entryLine}
        </Text>
        {view.note ? <Caption data-part="note">{text(view.note)}</Caption> : null}
        {view.example ? <Caption data-part="example">{t("task.example", { example: exprText(view.example) })}</Caption> : null}
        {summaryLine && !repeated ? (
          <Text kind="body" as="p" data-part="summary">
            {summaryLine}
          </Text>
        ) : null}
      </StageSay>
    );

  return (
    <Stage>
      {title ? <StageTitle>{title}</StageTitle> : null}
      <WorldFrame overlay={overlay}>{renderWorld?.(view)}</WorldFrame>
      <LessonPanel
        view={view}
        text={text}
        onSubmit={(input) => go(submit(lesson, run, input))}
        onHint={() => go(askHint(lesson, run))}
        onNext={() => go(next(lesson, run))}
        onRestart={restart}
        aside={aside}
        finish={typeof finish === "function" ? (view.phase === "finished" ? finish(view) : null) : finish}
        walk={import.meta.env.DEV ? { examples: lesson.ids.join("|"), seed: lesson.seed } : undefined}
      />
    </Stage>
  );
}
