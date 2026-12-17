import { buildLesson } from "@/lessons/engine";
import type { FinishedView, LessonSpec, Picture as LessonPicture, View } from "@/lessons/engine";
import type { Picture as WorldPicture, Word } from "@/world/vocabulary";

/**
 * the picture of the world for what is on the page. a lesson names a thing as a word with its parameters
 * (`{ word: "frame10", params: { filled: 7 } }`); the world reads the parameters beside the word
 * (`{ word: "frame10", filled: 7 }`). this is the one place where the two meet.
 */
export function worldPicture(picture: LessonPicture): WorldPicture {
  return picture.map(({ word, params }) => ({ word, ...params }) as unknown as Word);
}

/**
 * the last picture of a lesson that is over: the check of its last step. a lesson of a topic that has no picture of
 * its end of its own shows this. the lesson is made again from the examples it was made of (a lesson made with an
 * account has no other way back to them), and, when its kinds have no list of examples, from its seed.
 */
function lastPicture(spec: LessonSpec, finished: FinishedView): LessonPicture {
  const attempts = [() => buildLesson(spec, finished.seed, finished.summary.examples.map((example) => example.key)), () => buildLesson(spec, finished.seed)];
  for (const attempt of attempts) {
    try {
      const steps = attempt().steps;
      return steps[steps.length - 1].after;
    } catch {
      // the next way back
    }
  }
  return [];
}

/**
 * what the world shows for the view of a lesson: the picture of the step, or, when the lesson is over, the picture
 * of the end that the topic describes, and the last picture of the lesson when it describes none
 */
export function pictureOf(view: View, spec: LessonSpec, end?: LessonPicture): WorldPicture {
  if (view.phase !== "finished") return worldPicture(view.picture);
  return worldPicture(end ?? lastPicture(spec, view));
}
