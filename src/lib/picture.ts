import { buildLesson } from "@/lessons/engine";
import type { EndPicture, FinishedView, Lesson, LessonSpec, Picture as LessonPicture, View } from "@/lessons/engine";import { FRAME_ROW, FRAME_X, partKeys } from "@/world/vocabulary";
import type { Anchor, BuildWord, Picture as WorldPicture, Word } from "@/world/vocabulary";

/**
 * the lines of a lesson's text file that name the two frames of a picture, the first frame (frame 0) and the second (frame 1).
 * a picture with one frame has no label; with two, each is named, so that "the first frame" and "the second frame" of a condition
 * are not left to be guessed (F4-TEXTS.md, item 2). the lines are in src/explain/<topic>/lesson.<lang>.json
 */
export const FRAME_LINES = ["frame.first", "frame.second"] as const;
export type FrameLine = (typeof FRAME_LINES)[number];

/** the height over the ground, in blocks, at which a label hangs over its frame: over the blocks and the knob of a lid */
const FRAME_LABEL_HEIGHT = 2.4;
/** the z between the two rows of places of a frame */
const FRAME_MIDDLE_Z = 0.5;

/** the numbers of the frames a picture draws (a lid over a frame is not a frame), without repeats and in order */
export function framesOf(picture: WorldPicture): (0 | 1)[] {
  const frames = new Set<0 | 1>();
  for (const word of picture) if (word.word === "frame10") frames.add(word.frame);
  return [...frames].sort();
}

/**
 * the points of the scene for the labels of the frames of a picture: over the middle of each frame, and only when the picture
 * has two. the id of a point is the line of the text that names it
 */
export function frameAnchors(picture: WorldPicture): Anchor[] {
  const frames = framesOf(picture);
  if (frames.length < 2) return [];
  return frames.map((frame) => ({ id: FRAME_LINES[frame], at: [FRAME_X[frame] + Math.floor(FRAME_ROW / 2), FRAME_LABEL_HEIGHT, FRAME_MIDDLE_Z] }));
}

/**
 * the picture of the world for what is on the page. a lesson names a thing as a word with its parameters
 * (`{ word: "frame10", params: { filled: 7 } }`); the world reads the parameters beside the word
 * (`{ word: "frame10", filled: 7 }`). this is the one place where the two meet.
 */
export function worldPicture(picture: LessonPicture): WorldPicture {
  return picture.map(({ word, params }) => ({ word, ...params }) as unknown as Word);
}

/* ---------- the dragon's chips of a house (.local/sandbox/spec-table-dragon.md 3, "Разрушение") ---------- */

/**
 * the keys of the blocks a picture grows in now (the parts of its building words after the `placed`, the `building` of them): only whole blocks, never a flower, a box, a plate or a thing
 * that grows with a part (`extras`). of the picture after a right answer in a house: the blocks that part put up, which the dragon may chip off once it stands
 */
export function growingBlockKeys(picture: WorldPicture): string[] {
  return picture.flatMap((w) => {
    if (w.word !== "build" || w.building <= 0) return [];
    const keys = partKeys(w);
    return w.parts.flatMap((part, i) => (i >= w.placed && i < w.placed + w.building && part.kind === "block" ? [keys[i]] : []));
  });
}

/**
 * the blocks each part of a house before the task `taskIndex` put up, in the order of building, each as the keys of its blocks in the order they were laid: of the pictures after the
 * right answers of the steps of those tasks (the examples that were played, as the lesson has them now). a garden puts up no block, so its list is empty; the blocks the rabbits laid
 * (`LAID`), the frame and the part in hand are in none
 */
export function builtBlocks(lesson: Lesson, taskIndex: number): string[][] {
  return Array.from({ length: Math.max(0, Math.min(taskIndex, lesson.tasks.length)) }, (_, task) =>
    lesson.steps.filter((step) => step.taskIndex === task).flatMap((step) => growingBlockKeys(worldPicture(step.after))),
  );
}

/**
 * which blocks `chipped` blocks off are (the engine counts them, damage.ts `chipPiece`; the picture says which): from the last part built back, a part with no block passed over, and of
 * a part the last laid first (the top of what it put up). never more than the parts hold
 */
export function chippedKeys(parts: readonly (readonly string[])[], chipped: number): string[] {
  const out: string[] = [];
  for (let p = parts.length - 1; p >= 0 && out.length < chipped; p--) {
    for (let i = parts[p].length - 1; i >= 0 && out.length < chipped; i--) out.push(parts[p][i]);
  }
  return out;
}

/** the dragon's marks of the blocks of a house, by their keys: chipped off (not there; they fall apart as they go), scorched by its fire (charred), and mended (they grow back) */
export type BlockMarks = { chipped?: readonly string[]; charred?: readonly string[]; mended?: readonly string[] };

/**
 * a picture with the dragon's marks put in its building words (vocabulary.ts, `BuildWord.chipped`, `charred`, `mended`): each block that stands (a part before the `placed`) and is named
 * is marked by its index in the word it stands in. what grows in now (the part of the example in hand) is never marked, nor anything but a whole block
 */
export function markBlocks(picture: WorldPicture, marks: BlockMarks): WorldPicture {
  const sets = { chipped: new Set(marks.chipped ?? []), charred: new Set(marks.charred ?? []), mended: new Set(marks.mended ?? []) };
  if (sets.chipped.size + sets.charred.size + sets.mended.size === 0) return picture;
  return picture.map((w): Word => {
    if (w.word !== "build" || w.placed <= 0) return w;
    const keys = partKeys(w);
    const of = (set: ReadonlySet<string>): number[] => w.parts.flatMap((part, i) => (i < w.placed && part.kind === "block" && set.has(keys[i]) ? [i] : []));
    const found = { chipped: of(sets.chipped), charred: of(sets.charred), mended: of(sets.mended) };
    if (found.chipped.length + found.charred.length + found.mended.length === 0) return w;
    const word: BuildWord = { ...w };
    if (found.chipped.length > 0) word.chipped = found.chipped;
    if (found.charred.length > 0) word.charred = found.charred;
    if (found.mended.length > 0) word.mended = found.mended;
    return word;
  });
}

/**
 * the lesson that is over, made again from the examples it was made of (a lesson made with an account has no other way
 * back to them), and, when its kinds have no list of examples, from its seed; null when neither way gives it
 */
function lessonOf(spec: LessonSpec, finished: FinishedView): Lesson | null {
  const attempts = [() => buildLesson(spec, finished.seed, finished.summary.examples.map((example) => example.key)), () => buildLesson(spec, finished.seed)];
  for (const attempt of attempts) {
    try {
      return attempt();
    } catch {
      // the next way back
    }
  }
  return null;
}

/** the last picture of a lesson that is over: the check of its last step. a lesson of a topic that has no picture of its end of its own shows this */
function lastPicture(lesson: Lesson | null): LessonPicture {
  return lesson?.steps[lesson.steps.length - 1]?.after ?? [];
}

/**
 * what the world shows for the view of a lesson: the picture of the step, or, when the lesson is over, the picture
 * of the end that the topic describes (given the lesson that was played, when it is a function), and the last picture
 * of the lesson when it describes none
 */
export function pictureOf(view: View, spec: LessonSpec, end?: EndPicture): WorldPicture {
  if (view.phase !== "finished") return worldPicture(view.picture);
  if (end && typeof end !== "function") return worldPicture(end);
  const lesson = lessonOf(spec, view);
  return worldPicture(end && lesson ? end(lesson) : lastPicture(lesson));
}
