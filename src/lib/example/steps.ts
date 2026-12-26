import { GROUND, extentOfThings, labelHalf, labelPoint, type Leave, type Thing } from "@/world/example/scene";
import type { Box3, Vec3 } from "@/world/vocabulary";
import type { Example, Op } from "./example";

/**
 * the steps of a way of showing an example: each a scene of things (world/example/scene.ts) and a short line that says what happens in it, for the line over the picture. a way is a
 * pure function from an example to its steps, so a test can count what the last scene holds. a step that only joins two others (things gather, and then click) goes on by itself.
 */

/** a line of a step: the key of its text (under "example.say") and the numbers it names */
export type Say = { readonly key: string; readonly params?: Readonly<Record<string, number | string | undefined>> };

export type Step = {
  readonly things: readonly Thing[];
  readonly say: Say;
  /** how the things of the scene before that are not in this one leave it */
  readonly leave?: Leave;
  /** the step goes on to the next by itself when its scene comes to rest */
  readonly auto?: true;
  /** the words that stand on the ground over the columns of the scene ("десятки", "единицы"): the key of each (under "example.heads") and where it stands */
  readonly heads?: readonly Head[];
  /**
   * the running count over the scene ("шаров: 3", "шаров: 4" … then the record "24 : 2 = 12"): where it stands, and each text (its key under "example.heads") from its second of
   * the step (the owner's plan, .local/sandbox/food-snow-ways.md, section 0: "нарастающий итог над сценой")
   */
  readonly tally?: StepTally;
};

/** a word on the ground of a scene: the key of its text under "example.heads", and its place; `stand` words stand on a sign of the scene and are not moved clear of it */
export type Head = { readonly key: string; readonly at: Vec3; readonly params?: Readonly<Record<string, string | number>>; readonly stand?: true };

/** the running count of a step: its place, and its texts by their seconds */
export type StepTally = { readonly at: Vec3; readonly marks: readonly { readonly t: number; readonly key: string; readonly params?: Readonly<Record<string, string | number>> }[] };

/** what the things of an example are: blocks, or rabbits with carrots, cats with fish, apples */
export const THINGS = ["blocks", "bunnies", "cats", "apples"] as const;
export type Things = (typeof THINGS)[number];

export type Way = {
  readonly id: string;
  readonly op: Op;
  /** the place of the way among the ways of its action */
  readonly rank: number;
  /** whether it can show the example (a way that does not fit is not offered) */
  fits(example: Example): boolean;
  /** whether it shows animals and food as well as blocks */
  readonly things?: true;
  /** whether it shows tens and ones (the first time, the meeting of the cube, the bar and the plate comes before it) */
  readonly tens?: true;
  /** the name of the way for this example, when it is not the way's own (under "example.ways") */
  name?(example: Example): string;
  /**
   * the way "Покажи по-другому" goes on to from this one, when it fits the example, and what its first line says then (the snow field lies as the floor of tiles does: "рядов 12, в
   * каждом 2"); left out, the next way that fits
   */
  bridge?(example: Example): { readonly way: string; readonly say: Say } | null;
  /** the steps; the last is the end, whose line says the answer in words */
  steps(example: Example, things: Things): Step[];
};

/** a word on the ground ("десятки") as the camera holds it: its width and height over the ground, in blocks (the word's sprite in world/example/guest.ts is 0.9 high, four times as wide) */
const HEAD_HALF = 1.4;
const HEAD_HIGH = 1.5;

/**
 * what the camera of a step holds, part by part: each thing where it comes to rest, the circle of its number, and each word on the ground. the camera holds these and not the box
 * round them all, so a tall tower at the back and a low row in front do not keep it far away (the owner, 23.12.2026: on a phone the numbers over the blocks could not be read)
 */
export function partsOfStep(step: Step): Box3[] {
  const parts: Box3[] = [];
  for (const thing of step.things) {
    const box = extentOfThings([{ ...thing, from: undefined, via: undefined }]);
    if (box) parts.push(box);
    if (thing.num === undefined) continue;
    const [x, y, z] = labelPoint(thing);
    const r = labelHalf(thing);
    parts.push({ x: [x - r, x + r], y: [y - r, y + r], z: [z - r, z + r] });
  }
  for (const head of step.heads ?? []) {
    const y = Math.max(GROUND, head.at[1]);
    parts.push({ x: [head.at[0] - HEAD_HALF, head.at[0] + HEAD_HALF], y: [y, y + HEAD_HIGH], z: [head.at[2] - 0.2, head.at[2] + 0.2] });
  }
  if (step.tally) {
    const [x, y, z] = step.tally.at;
    parts.push({ x: [x - TALLY_HALF, x + TALLY_HALF], y: [y - TALLY_HIGH / 2, y + TALLY_HIGH / 2], z: [z - 0.2, z + 0.2] });
  }
  return parts;
}

/** the running count over a scene as the camera holds it: half its width and its height, in blocks (a word of a dozen letters, a little larger than a word on the ground) */
const TALLY_HALF = 2.4;
const TALLY_HIGH = 1.3;

/** the parts of every step of a showing, each once: the camera holds them all, so it stands still from step to step */
export function showingParts(steps: readonly Step[]): Box3[] {
  const seen = new Map<string, Box3>();
  for (const step of steps) for (const part of partsOfStep(step)) seen.set([part.x, part.y, part.z].flat().map((v) => v.toFixed(2)).join(","), part);
  return [...seen.values()];
}

/** the box round the parts of a step (`partsOfStep`) */
export function boxOfParts(parts: readonly Box3[]): Box3 | null {
  if (parts.length === 0) return null;
  const range = (k: "x" | "y" | "z"): [number, number] => [Math.min(...parts.map((p) => p[k][0])), Math.max(...parts.map((p) => p[k][1]))];
  return { x: range("x"), y: range("y"), z: range("z") };
}

/** the box all the steps of a way take, with every place a thing passes through */
export function extentOfSteps(steps: readonly Step[]): Box3 | null {
  const heads = steps.flatMap((s) => s.heads ?? []).map((h): Thing => ({ id: `head:${h.key}`, look: "tile", tone: "tile", at: h.at }));
  return extentOfThings([...steps.flatMap((s) => s.things), ...heads]);
}
