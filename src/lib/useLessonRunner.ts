import { useRef, useState } from "react";
import { gameBus } from "@/game/bus";
import { lineText } from "@/explain/texts";
import { answer, askHint, forget, freshLesson, keep, learn, next, resume, start, viewOf } from "@/lessons/engine";
import type { Lesson, LessonSpec, Run, TextRef, View } from "@/lessons/engine";
import { useAnswerBeat } from "@/lib/answerBeat";
import type { Picked } from "@/lib/answerBeat";
import { browserSeed, storeAccount, storeProgress, storedAccount, storedProgress, today } from "@/lib/lessons";
import { growingBlockKeys, worldPicture } from "@/lib/picture";
import type { Picture } from "@/world/vocabulary";

/** every so many right answers in a row sound as a streak */
const STREAK = 3;

/** the picture of a step that was just solved, when blocks are built in it; null when nothing is */
function builtAfter(lesson: Lesson, run: Run): Picture | null {
  const view = viewOf(lesson, run);
  if (view.phase === "finished") return null;
  const picture = worldPicture(view.picture);
  return growingBlockKeys(picture).length > 0 ? picture : null;
}

export type LessonRunnerOptions = {
  /** the lesson or the house, as its topic describes it */
  spec: LessonSpec;
  /** the name this occasion is kept under, from `occasionKey`: the same name gives the same place after a reload */
  occasion: string;
  /** the seed of the address, when it has one */
  seed?: number;
  /** the examples of the address, in place of a seed */
  tasks?: readonly string[];
  /** where a new seed comes from; the browser's own unless a test says otherwise */
  freshSeed?: () => number;
};

export type LessonRunner = {
  readonly lesson: Lesson;
  readonly run: Run;
  readonly view: View;
  /**
   * the answer just pressed, while its beat lasts (answerBeat.ts): the view is still that of the example it was given to, its button is marked, and no other press counts. null
   * at every other time
   */
  readonly picked: Picked | null;
  /** the picture that is built when the right answer held now is applied, or null: given to the world (world/cueContext.ts), which lights up the place of what is new in it */
  readonly coming: Picture | null;
  /** the words of a line of the lesson's texts, in the language of the reader */
  readonly text: (ref: TextRef) => string;
  /** an answer chosen: in a house a wrong one brings another example for the same part (the engine's `answer`) */
  readonly onAnswer: (input: string) => void;
  readonly onHint: () => void;
  readonly onNext: () => void;
  /** the occasion begun afresh */
  readonly onRestart: () => void;
  /** how many answers were given on this page (a new number is a new answer, though the run may say the same as before: the dragon by a house reacts to each) */
  readonly answers: number;
  /** how many times the occasion was begun afresh on this page */
  readonly restarts: number;
};

/**
 * the one way a lesson or a house is run, wherever it is shown: on its page (LessonRun) and in the dialogue of the game at a sign of the village or at the board of the camp
 * (GameLesson). the top view and the sign are two ways to the same building of a house (the owner, 23.12.2026), so they share this: the engine's state, kept in the browser after
 * every action under the occasion's name, the account of examples weighing a new lesson and added to at its end, the swap of an example after a slip in a house, the hint and
 * the words of a slip. only the frame round the task differs.
 */
export function useLessonRunner({ spec, occasion, seed, tasks, freshSeed = browserSeed }: LessonRunnerOptions): LessonRunner {
  const [state, setState] = useState<{ lesson: Lesson; run: Run }>(() => resume(storedProgress(), occasion, spec, { seed, tasks, freshSeed: freshSeed(), account: storedAccount() }));
  const { lesson, run } = state;
  /** the right answers in a row, with no slip between (for the sound of a streak) */
  const streak = useRef(0);
  const [answers, setAnswers] = useState(0);
  const [restarts, setRestarts] = useState(0);
  const beat = useAnswerBeat();
  const [coming, setComing] = useState<Picture | null>(null);

  /** a new run of the same lesson becomes the state and is kept; a lesson that has just ended is added to the account of examples */
  const go = (updated: Run, now: Lesson = lesson) => {
    storeProgress(keep(storedProgress(), occasion, now, updated, today()));
    if (updated.phase === "finished" && run.phase !== "finished") storeAccount(learn(storedAccount(), now, updated));
    setState({ lesson: now, run: updated });
  };

  return {
    lesson,
    run,
    view: viewOf(lesson, run),
    answers,
    restarts,
    text: (ref) => lineText(spec.id, ref.id, ref.values),
    picked: beat.picked,
    coming,
    onAnswer: (input) => {
      // a press while an answer is held, or on a step that is not asked, is no answer
      if (beat.busy() || run.phase !== "asking") return;
      const after = answer(spec, lesson, run, input, storedAccount());
      // the sound of the answer (src/game/sounds.json, "training"): right, or a soft "try again"; every few right ones in a row a streak instead
      // a right answer that only mended a house the dragon chipped (`repaired`) is right too, though the part waits for another example
      const right = after.run.phase === "solved" || after.run.feedback === "repaired";
      streak.current = right ? streak.current + 1 : 0;
      // the sound comes with the press; what the answer does (the house built, mended or chipped, the example changed, the words said of it) comes after the beat (answerBeat.ts)
      gameBus.emit({ type: "training", what: right ? (streak.current % STREAK === 0 ? "streak" : "right") : "wrong" });
      // something is built after it: its place lights up while the answer is held, and calls the eyes there
      const next = after.run.phase === "solved" ? builtAfter(after.lesson, after.run) : null;
      const applied = () => {
        setComing(null);
        go(after.run, after.lesson);
        setAnswers((n) => n + 1);
      };
      if (next) {
        gameBus.emit({ type: "training", what: "cue" });
        setComing(next);
      }
      beat.hold(input, right, applied, next !== null);
    },
    onHint: () => {
      if (beat.busy()) return;
      gameBus.emit({ type: "training", what: "hint" });
      go(askHint(lesson, run));
    },
    onNext: () => {
      if (beat.busy()) return;
      const after = next(lesson, run);
      const parts = spec.plan.some((entry) => entry.part !== undefined);
      // a house: the part of the task just done is built into it; at the end it stands whole with the cat of the reward
      const before = viewOf(lesson, run);
      const now = viewOf(lesson, after);
      if (parts && before.phase !== "finished" && now.phase !== "finished" && now.position.task > before.position.task) gameBus.emit({ type: "training", what: "build" });
      if (after.phase === "finished" && run.phase !== "finished") {
        gameBus.emit({ type: "training", what: "done" });
        if (parts) {
          gameBus.emit({ type: "training", what: "build" });
          gameBus.emit({ type: "training", what: "reward" });
        }
      }
      go(after);
    },
    onRestart: () => {
      beat.drop();
      setComing(null);
      const fresh = freshLesson(spec, { seed, tasks, freshSeed: freshSeed(), account: storedAccount() });
      const begun = start(fresh);
      storeProgress(keep(forget(storedProgress(), occasion), occasion, fresh, begun));
      setState({ lesson: fresh, run: begun });
      setRestarts((n) => n + 1);
    },
  };
}
