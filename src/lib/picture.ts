import { buildLesson } from "@/lessons/engine";
import type { EndPicture, FinishedView, Lesson, LessonSpec, Picture as LessonPicture, View } from "@/lessons/engine";
import { FRAME_ROW, FRAME_X } from "@/world/vocabulary";
import type { Anchor, Picture as WorldPicture, Word } from "@/world/vocabulary";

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
