import type { CastleTask } from "./castle";

/**
 * THE TASKS OF THE CASTLE: the numbers and the answers. this is the file to change.
 *
 * one line is one task. `key` is the place of the castle the task opens (the list of places is in groups.ts); `a` and `b` are the numbers the words of the task show where they
 * write {{a}} and {{b}}; `answer` is the number the child must choose (the wrong ones beside it are the slips of the example, made by the page).
 *
 * the words of a task are in src/explain/castle/tasks.ru.json (and .en, .ko, .fr), under the same key:
 *   "<key>.story"   the story
 *   "<key>.ask"     the question
 *   "<key>.hint"    the hint of this task, when it has its own; without it the hint of the method is shown ("hint.add", "hint.sub", "hint.mul", "hint.div")
 *
 * the tests check each line (`npm run test -- castle`): the answer must be what a and b give by the method (add a + b, sub a - b, mul a · b, div a : b). a story whose answer is not
 * that (two actions, say) is written with `own: true`, and then the answer is taken as it is written:
 *   { key: "moat", method: "add", numbers: { a: 8, b: 7 }, answer: 20, own: true },
 *
 * a place with no line here has no task: its step is opened by the button "next".
 */
export const CASTLE_TASKS: readonly CastleTask[] = [
  // the building, stage by stage
  { key: "moat", method: "add", numbers: { a: 8, b: 7 }, answer: 15 },
  { key: "wall-front", method: "sub", numbers: { a: 14, b: 6 }, answer: 8 },
  { key: "walls", method: "mul", numbers: { a: 4, b: 6 }, answer: 24 },
  { key: "towers-front", method: "add", numbers: { a: 9, b: 5 }, answer: 14 },
  { key: "towers-back", method: "sub", numbers: { a: 16, b: 7 }, answer: 9 },
  { key: "gate-towers", method: "mul", numbers: { a: 2, b: 8 }, answer: 16 },
  { key: "hall-walls", method: "add", numbers: { a: 7, b: 6 }, answer: 13 },
  { key: "hall-roof", method: "div", numbers: { a: 18, b: 3 }, answer: 6 },
  { key: "vestibule", method: "sub", numbers: { a: 12, b: 5 }, answer: 7 },
  { key: "tower-bedroom", method: "mul", numbers: { a: 3, b: 5 }, answer: 15 },
  { key: "tower-music", method: "add", numbers: { a: 6, b: 8 }, answer: 14 },
  { key: "passages", method: "div", numbers: { a: 20, b: 4 }, answer: 5 },
  { key: "kitchen", method: "sub", numbers: { a: 15, b: 8 }, answer: 7 },
  { key: "library", method: "mul", numbers: { a: 5, b: 7 }, answer: 35 },
  { key: "dragon-shaft", method: "add", numbers: { a: 9, b: 9 }, answer: 18 },
  { key: "dragon-top", method: "sub", numbers: { a: 13, b: 4 }, answer: 9 },
  { key: "yard", method: "div", numbers: { a: 24, b: 6 }, answer: 4 },
  { key: "gates", method: "mul", numbers: { a: 2, b: 9 }, answer: 18 },
  { key: "lights", method: "add", numbers: { a: 8, b: 4 }, answer: 12 },
  { key: "dragon", method: "div", numbers: { a: 16, b: 2 }, answer: 8 },

  // the annexes
  { key: "annex:gardens", method: "mul", numbers: { a: 3, b: 4 }, answer: 12 },
  { key: "annex:greenhouse", method: "sub", numbers: { a: 17, b: 9 }, answer: 8 },
  { key: "annex:tower", method: "add", numbers: { a: 5, b: 7 }, answer: 12 },

  // the sealed doors of the vestibule
  { key: "door:niche-west", method: "div", numbers: { a: 12, b: 3 }, answer: 4 },
  { key: "door:niche-east", method: "sub", numbers: { a: 11, b: 3 }, answer: 8 },

  // the chests of the rooms
  { key: "chest:throne", method: "mul", numbers: { a: 6, b: 3 }, answer: 18 },
  { key: "chest:bedroom", method: "add", numbers: { a: 7, b: 4 }, answer: 11 },
  { key: "chest:music", method: "div", numbers: { a: 15, b: 5 }, answer: 3 },
  { key: "chest:library", method: "mul", numbers: { a: 4, b: 8 }, answer: 32 },
  { key: "chest:kitchen", method: "sub", numbers: { a: 18, b: 9 }, answer: 9 },
  { key: "chest:greenhouse", method: "add", numbers: { a: 6, b: 5 }, answer: 11 },
  { key: "chest:tower", method: "div", numbers: { a: 21, b: 7 }, answer: 3 },
];
