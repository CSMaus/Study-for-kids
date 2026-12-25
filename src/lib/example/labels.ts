import { LABEL_LIFT, LABEL_RADIUS, LABEL_SIZE, labelPoint, sizeOf, valueOf, type Look, type Thing } from "@/world/example/scene";
import { cameraFor, makeProjector, type Projector } from "@/world/cameras";
import type { Box3, Vec3 } from "@/world/vocabulary";
import type { Step } from "./steps";

/**
 * the numbers over the things of a scene. every thing that is counted (a cube, an animal, a food) carries its number at every step, and no number is ever taken off (the owner,
 * 23.12.2026: "где циферки над кубиками?"; an earlier rule here took off the smaller of two numbers that would touch, as a made up camera saw them, and on a floor seen at a low
 * angle it took off half the count that never touched on the screen). a sign of a cube stands on its front face, so in a tower each number is on its own cube (labelPoint)
 */

/** the picture the signs are measured in by the tests: a middle shape between a phone upright and a wide screen, in pixels */
const PICTURE: readonly [number, number] = [1000, 900];

/** where the signs land: the camera of the example holding the box of a showing, with the signs over its top */
export function signProjector(box: Box3): Projector {
  const holds: Box3 = { x: box.x, y: [box.y[0], box.y[1] + LABEL_LIFT + LABEL_SIZE], z: box.z };
  return makeProjector(cameraFor("example", PICTURE[0] / PICTURE[1], holds), PICTURE[0], PICTURE[1]);
}

/** whether the signs of two things would touch, as `project` puts them on the picture */
export function signsTouch(a: Thing, b: Thing, project: Projector, room = 1): boolean {
  const p = project(labelPoint(a), 2 * LABEL_RADIUS);
  const q = project(labelPoint(b), 2 * LABEL_RADIUS);
  if (!p || !q) return false;
  return Math.hypot(p.x - q.x, p.y - q.y) < (p.r + q.r) * room;
}

/** the looks that are counted one by one; a thing that only shows the way (the rabbit that hops a number line, the rabbit given to) has the value 0 and is not counted */
const COUNTED: ReadonlySet<Look> = new Set<Look>(["cube", "bunny", "cat", "carrot", "fish", "apple"]);
export const isCounted = (t: Thing): boolean => COUNTED.has(t.look) && t.tone !== "ghost" && valueOf(t) === 1;

/**
 * the things of a step with every counted thing numbered: what the way numbered keeps its number; what it left bare is counted one after another as the list has them, going on from
 * the last number met (a wall of 6 · 4 that wrote only 6, 12, 18, 24 at the ends of its rows reads 1 … 24). a share (`group`) has a count of its own: the pile of a division is
 * 1 … a while the shares count 1 … q each
 */
export function countThings(things: readonly Thing[]): Thing[] {
  const keyOf = (t: Thing) => (t.group !== undefined ? `g${t.group}` : "all");
  const last = new Map<string, number>();
  return things.map((t) => {
    // a bar of ten or a plate of a hundred in the count goes on from its number (10, 20, then 21 on the cube after it), and keeps the number the way gave it
    const bulk = (t.look === "ten" || t.look === "hundred") && t.tone !== "ghost";
    if (!isCounted(t) && !bulk) return t;
    if (t.num !== undefined) {
      last.set(keyOf(t), t.num);
      return t;
    }
    const n = (last.get(keyOf(t)) ?? 0) + (bulk ? valueOf(t) : 1);
    last.set(keyOf(t), n);
    return { ...t, num: n };
  });
}

/** how far a word on the ground stands in front of the front face of the things over it, and how far to each side of its middle it reaches (a word of ten letters, as the camera sees it) */
export const HEAD_CLEAR = 1.8;
const HEAD_HALF = 2.2;
/** how far one word on the ground stands behind another so they do not lie on each other */
const HEAD_ROW = 1.3;

/**
 * the words on the ground ("десятки", "ещё 4") moved forward until they stand clear in front of the things over them: a word a little in front of a row of cubes lay over the numbers on
 * their faces, seen from above (the owner, 23.12.2026: "тексты вылезают", 33 − 29 "десятки" under 3 and 4)
 */
export function clearHeads(step: Step): Step {
  if (!step.heads?.length) return step;
  const heads = step.heads.map((h) => {
    // a word that stands on a sign of the scene (the snow field's drift and flag) is where the sign is
    if (h.stand) return h;
    const [x, y, z] = h.at;
    let front = -Infinity;
    for (const t of step.things) {
      const [w, , d] = sizeOf(t);
      if (t.at[0] + w / 2 < x - HEAD_HALF || t.at[0] - w / 2 > x + HEAD_HALF) continue;
      // what stands wholly in front of the word is not what it names: it does not push the word on ("9" of a frame went past the row "ещё 4" in front of it)
      if (t.at[2] - d / 2 >= z) continue;
      front = Math.max(front, t.at[2] + d / 2);
    }
    return front + HEAD_CLEAR > z ? { ...h, at: [x, y, front + HEAD_CLEAR] as Vec3 } : h;
  });
  // two words moved to one place ("9" of a frame pushed onto "ещё 4" of the row in front of it) stand one behind the other
  const placed: Vec3[] = [];
  const apart = heads.map((h) => {
    if (h.stand) return h;
    let z = h.at[2];
    for (let moved = true; moved; ) {
      moved = false;
      for (const p of placed) {
        // a small slack: p + HEAD_ROW read back as a hair under HEAD_ROW away, and the loop never ended
        if (Math.abs(p[0] - h.at[0]) < 2 * HEAD_HALF && Math.abs(p[2] - z) < HEAD_ROW - 1e-6) {
          z = p[2] + HEAD_ROW;
          moved = true;
        }
      }
    }
    const at: Vec3 = [h.at[0], h.at[1], z];
    placed.push(at);
    return z === h.at[2] ? h : { ...h, at };
  });
  return { ...step, heads: apart };
}

/** a count with more numbers than this is written by its rows: 81 numbers of a wall of 9 · 9 lay on each other and were 9 to 15 px on a phone held across */
export const MANY_NUMBERS = 40;

/**
 * a big count numbered as a good picture book numbers it (the owner, 24.12.2026: "где чисел слишком много для места, подписывай ряды, столбцы и итог"): the first row keeps every
 * number (1 … 9, how many in a row), every other row only its last (18, 27 … 81, the count going on row by row, and the last is the whole). a row is the things at one height and one
 * depth. what the way numbered itself is never taken off, and a count of MANY_NUMBERS or fewer keeps every number
 */
export function thinCount(raw: readonly Thing[], counted: readonly Thing[]): Thing[] {
  const keyOf = (t: Thing) => (t.group !== undefined ? `g${t.group}` : "all");
  const byCount = new Map<string, number[]>();
  counted.forEach((t, i) => {
    if (t.num === undefined || !isCounted(t)) return;
    const list = byCount.get(keyOf(t)) ?? [];
    list.push(i);
    byCount.set(keyOf(t), list);
  });
  const quiet = new Set<number>();
  for (const list of byCount.values()) {
    if (list.length <= MANY_NUMBERS) continue;
    const rowOf = (i: number) => `${Math.round(counted[i].at[1] * 2)},${Math.round(counted[i].at[2] * 2)}`;
    const rows = new Map<string, number[]>();
    for (const i of list) rows.set(rowOf(i), [...(rows.get(rowOf(i)) ?? []), i]);
    const first = rowOf(list.reduce((a, b) => ((counted[b].num ?? 0) < (counted[a].num ?? 0) ? b : a)));
    for (const [row, members] of rows) {
      if (row === first) continue;
      const last = members.reduce((a, b) => ((counted[b].num ?? 0) > (counted[a].num ?? 0) ? b : a));
      for (const i of members) if (i !== last && raw[i].num === undefined) quiet.add(i);
    }
  }
  return quiet.size === 0 ? [...counted] : counted.map((t, i) => (quiet.has(i) ? { ...t, num: undefined } : t));
}

/** the steps of a showing with every counted thing numbered (a big count by its rows, `thinCount`), and the words on the ground clear of them */
export function declutterSteps(steps: readonly Step[]): Step[] {
  return steps.map((step) => clearHeads({ ...step, things: thinCount(step.things, countThings(step.things)) }));
}
