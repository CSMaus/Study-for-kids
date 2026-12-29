import type { EndPicture, LessonSpec } from "@/lessons/engine";
import type { Picture as WorldPicture } from "@/world/vocabulary";
import { additionEnd } from "./addition/pictures";
import { additionLesson } from "./addition/lesson";
import { divisionEnd, divisionLesson } from "./division/lesson";
import { DEFAULT_BAND, type Band } from "@/world/band";
import { houseALesson, houseBLesson, houseFinale, houseSpecOf as addsubSpecOf } from "./house-addsub";
import { divisionHouses, houseFinale as houseDivFinale, houseSpecOf as divSpecOf } from "./house-div";
import { houseFinale as houseMultFinale, houseSpecOf as multSpecOf, multiplicationHouses } from "./house-mult";
import { multiplicationEnd, multiplicationLesson } from "./multiplication/lesson";
import { lessonEndOf } from "./subtraction/pictures";
import { subtractionLesson } from "./subtraction/lesson";

/**
 * the topics of the app. a topic is the name in the address (/topics/<topic>/lesson) and what the engine needs to run
 * its lesson; a new topic is a folder here with its description and its texts, and one line below. the page of a lesson
 * and the village read this list and nothing else.
 */
export type Topic = {
  /** the lesson of the topic, as the engine takes it; its texts are src/explain/<topic>/lesson.<lang>.json */
  readonly lesson: LessonSpec;
  /**
   * the picture of the world when the lesson is over, in the words of the lesson's pictures: a ready picture, or a
   * function from the lesson that was played (its last example); a topic with none shows the last picture of its lesson
   */
  readonly end?: EndPicture;
};

export const TOPICS: Readonly<Record<string, Topic>> = {
  addition: { lesson: additionLesson, end: additionEnd },
  subtraction: { lesson: subtractionLesson, end: (lesson) => lessonEndOf(lesson.tasks[lesson.tasks.length - 1].numbers.diff, lesson.steps[lesson.steps.length - 1].after) },
  multiplication: { lesson: multiplicationLesson, end: multiplicationEnd },
  // a training of the camp; its two houses (HOUSES) and its plot in the village (plots.ts) came on 28.12.2026
  division: { lesson: divisionLesson, end: divisionEnd },
};

/** the topics there are, by the name in the address */
export const TOPIC_IDS: readonly string[] = Object.keys(TOPICS);

/** the topic an address names, or null when the app has no such topic (yet) */
export function topicOf(id: string): Topic | null {
  return Object.hasOwn(TOPICS, id) ? TOPICS[id] : null;
}

/**
 * the houses of a topic: the one made at the lesson (a) and the one set for home (b). the plot of addition and
 * subtraction has one pair of houses, so both topics name the same descriptions.
 */
export const HOUSES: Readonly<Record<string, { readonly a: LessonSpec; readonly b: LessonSpec }>> = {
  addition: { a: houseALesson, b: houseBLesson },
  subtraction: { a: houseALesson, b: houseBLesson },
  multiplication: multiplicationHouses,
  // added on 28.12.2026, after the houses above: a new name of the record (division/house/a and b), which no record of before has
  division: divisionHouses,
};

/** the houses of a topic for a band of classes: the tasks of a band are the topic's (TASK_SETS of its folder), the plan of the house is the same for every band */
const HOUSES_OF_BAND: Readonly<Record<string, (which: "a" | "b", band: Band) => LessonSpec>> = {
  addition: addsubSpecOf,
  subtraction: addsubSpecOf,
  multiplication: multSpecOf,
  division: divSpecOf,
};

/** the house of a topic for a band (the younger classes unless told), or null when the topic has none (yet) or `which` is neither a nor b */
export function houseOf(topic: string, which: string, band: Band = DEFAULT_BAND): LessonSpec | null {
  if (!Object.hasOwn(HOUSES, topic)) return null;
  if (which !== "a" && which !== "b") return null;
  return band === DEFAULT_BAND ? HOUSES[topic][which] : HOUSES_OF_BAND[topic](which, band);
}

/** the topic that owns the houses a topic shows: the first topic of `HOUSES` with the same houses, so that two topics of one plot keep one record of their houses */
export function houseTopicOf(topic: string): string | null {
  if (!Object.hasOwn(HOUSES, topic)) return null;
  return Object.keys(HOUSES).find((id) => HOUSES[id].a === HOUSES[topic].a) ?? topic;
}

/**
 * the world's picture for the end of a house (night, the cat, the finished house), by topic; a topic with none shows its
 * last picture. `examples` are the names of the examples the house was made of (`Lesson.ids`), for a house whose look
 * depends on them (the garden of a house of addition and subtraction has the size of its task)
 */
export const HOUSE_FINALES: Readonly<Record<string, (which: "a" | "b", seed?: number, examples?: readonly string[]) => WorldPicture>> = {
  addition: houseFinale,
  subtraction: houseFinale,
  multiplication: (which, seed = 0, examples) => houseMultFinale(which, seed, examples),
  division: (which, seed = 0, examples) => houseDivFinale(which, seed, examples),
};
