import { GROUND, TEN, sizeOf, valueOf, type Thing, type Tone } from "@/world/example/scene";
import type { Example } from "./example";
import { BAR_STEP, BAR_Y, countLook, cube, foodLook, group, groupWidth, placeValue, placeWidth, standing, thing, wallCell } from "./layout";
import type { Head, Step, Things } from "./steps";

/**
 * both numbers of the example stand on the scene as things from the first step, each its own group with its word over it (the owner, 23.12.2026: «ОБА ЧИСЛА ДОЛЖНЫ БЫТЬ
 * ВИЗУАЛИЗИРОВАНЫ»; .local/sandbox-ideas.md «Оба числа видны и разложены»). adding: each number its own colour, tens as bars; taking away: the first of ice, the others of fire;
 * times: the rows and how many in each; sharing: all there is and the parts it is shared into. a way whose own first step does not show them all begins with this step
 */

const GAP = 2;
const ADD_TONES: readonly Tone[] = ["a", "b", "c", "take"];
/** the rows of a times stand one over another, so a row longer than this is bars and cubes */
const WALL = 10;

const HUNDRED = 100;
/** the pile of a sharing stands behind the parts it is shared into */
const PILE_Z = -2.5;
/** the empty ground between the front row of that pile and the parts in front of it, in blocks (the things of a step stand at most 2 apart: spread.ts) */
const PARTS_GAP = 1.6;
/** the ones of a number stand as a wall this many across, so the number on the face of each is seen (ones lying in rows toward the viewer hid one another's numbers) */
const ONES_ACROSS = 5;
const onesWidth = (ones: number) => Math.min(ones, ONES_ACROSS);
/** the width of a number below a hundred as its bars standing and its ones as a wall */
const barsWidth = (tens: number) => (tens > 0 ? (tens - 1) * BAR_STEP + 1 : 0);
const PART_GAP = 0.8;
const wallWidth = (n: number) => {
  const tens = Math.floor(n / TEN);
  const ones = n % TEN;
  return barsWidth(tens) + (tens > 0 && ones > 0 ? PART_GAP : 0) + onesWidth(ones);
};
/** a number below a hundred from its left edge x: its bars of ten standing, then its ones as a wall five across */
function wallOf(prefix: string, n: number, tone: Tone, x: number): Thing[] {
  const tens = Math.floor(n / TEN);
  const ones = n % TEN;
  const bars = Array.from({ length: tens }, (_, k) => thing(`${prefix}t${k}`, "ten", tone, [x + 0.5 + k * BAR_STEP, BAR_Y, 0]));
  const onesX = x + barsWidth(tens) + (tens > 0 ? PART_GAP : 0) + onesWidth(ones) / 2;
  const cubes = Array.from({ length: ones }, (_, k) => cube(`${prefix}o${k}`, tone, wallCell(k, onesWidth(ones), onesX, 0)));
  return [...bars, ...cubes];
}

const head = (key: string, n: number | string, at: Head["at"]): Head => ({ key, params: { n }, at });

/** whether the words of a step name every number of the example */
export const namesAll = (step: Step, ex: Example): boolean => {
  const said = Object.values(step.say.params ?? {}).join(" ").split(/[^0-9]+/);
  return ex.terms.every((n) => said.includes(String(n)));
};

/**
 * whether a step shows every number of the example as things, and its words name them: the groups of an adding or a taking away, the whole of a times, the whole and the parts of a
 * sharing
 */
export function showsAll(step: Step, ex: Example): boolean {
  return namesAll(step, ex) && showsThings(step, ex);
}

/** whether a step shows every number of the example as things, whatever its words say */
export function showsThings(step: Step, ex: Example): boolean {
  const counted = step.things.filter((t) => t.tone !== "ghost" && t.look !== "tile" && valueOf(t) > 0);
  const total = counted.reduce((s, t) => s + valueOf(t), 0);
  if (ex.op === "add" || ex.op === "sub") {
    const byTone = new Map<Tone, number>();
    for (const t of counted) byTone.set(t.tone, (byTone.get(t.tone) ?? 0) + valueOf(t));
    const sums = [...byTone.values()];
    return ex.terms.every((n) => sums.includes(n)) && total === ex.terms.reduce((s, n) => s + n, 0);
  }
  if (ex.op === "mul") return total === ex.terms.reduce((s, n) => s * n, 1);
  const parts = step.things.filter((t) => valueOf(t) === 0 && t.num === undefined && t.look !== "plank").length;
  // a division by how many in each (the snow field: 2 cells to a snowball) shows its second number on a sign of its own, the flag over the first row
  const signed = step.things.some((t) => t.shows === ex.terms[1]) && step.things.some((t) => t.shows === ex.terms[0]);
  return total === ex.terms[0] && (parts >= ex.terms[1] || signed);
}

// a step of the snow field may keep every place and change only a look (snow becomes grass), a size (a snowball grows) or a jump (the jump of the end): those make it another step
const sceneKey = (step: Step): string =>
  step.things
    .map((t) => `${t.id}@${t.at.map((v) => v.toFixed(2)).join(",")}#${t.num ?? ""}${t.tone}${t.answer ? "!" : ""}${t.look}${t.scale ?? ""}${t.jump ?? ""}`)
    .sort()
    .join("|");

/**
 * the steps of a way begun by both numbers, shown once and then gone on with (the owner, 23.12.2026: "два шага показывают начальное значение, а потом заново перестраивают все"):
 * - the way's own first step shows them both: as it is;
 * - a later step of the way shows them both as things (the towers stand side by side): the steps before it are left out, and it says both numbers;
 * - none does: the step of both numbers comes first, its things named as the things of the way they become (by look, in the order the way brings them), so they move to their
 *   places and are not built anew; a thing the way brings in later waits where both numbers put it.
 * a step that shows the same things as the step before it is left out
 */
export function withBoth(own: readonly Step[], ex: Example, things: Things): Step[] {
  if (own.length === 0 || showsAll(own[0], ex)) return dropRepeats(own);
  const both = bothStep(ex, things);
  const k = own.findIndex((s) => showsThings(s, ex));
  if (k >= 0) return dropRepeats([{ ...own[k], say: both.say, heads: own[k].heads ?? headsUnder(own[k], both, ex) }, ...own.slice(k + 1)]);
  // the things of the way by look, in the order it first brings them
  const firstSeen = new Map<string, Thing>();
  for (const step of own) for (const t of step.things) if (!firstSeen.has(t.id)) firstSeen.set(t.id, t);
  const byLook = new Map<string, Thing[]>();
  for (const t of firstSeen.values()) byLook.set(t.look, [...(byLook.get(t.look) ?? []), t]);
  const taken = new Map<string, number>();
  const named = both.things.map((t) => {
    const k2 = taken.get(t.look) ?? 0;
    const match = byLook.get(t.look)?.[k2];
    if (!match) return t;
    taken.set(t.look, k2 + 1);
    return { ...t, id: match.id };
  });
  const start: Step = { ...both, things: named };
  // a thing of both numbers the way has not brought yet waits where it stands, until the way brings it
  const steps: Step[] = [start];
  const broughtBy = new Set<string>();
  for (const step of own) {
    for (const t of step.things) broughtBy.add(t.id);
    const waiting = named.filter((t) => !broughtBy.has(t.id) && firstSeen.has(t.id));
    steps.push(waiting.length ? { ...step, things: [...step.things, ...waiting] } : step);
  }
  return dropRepeats(steps);
}

/** how far in front of a group its word lies */
const HEAD_OUT = 1.6;

/**
 * the words of both numbers ("9", "ещё 4") put under the groups of a way's own step: each under the things of its number's colour, in front of them. a number whose colour the
 * step does not have (an animal keeps its own) has no word
 */
function headsUnder(step: Step, both: Step, ex: Example): Head[] | undefined {
  if (ex.op !== "add" && ex.op !== "sub") return undefined;
  const heads: Head[] = [];
  (both.heads ?? []).forEach((h, i) => {
    const tone = both.things.find((t) => t.id.startsWith(`n${i}_`))?.tone;
    const mine = step.things.filter((t) => t.tone === tone);
    if (!tone || mine.length === 0) return;
    const xs = mine.map((t) => t.at[0]);
    heads.push({ ...h, at: [(Math.min(...xs) + Math.max(...xs)) / 2, GROUND, Math.max(...mine.map((t) => t.at[2])) + HEAD_OUT] });
  });
  return heads.length > 0 ? heads : undefined;
}

/** the steps with each that shows the same things as the one before left out */
function dropRepeats(steps: readonly Step[]): Step[] {
  return steps.filter((s, i) => i === 0 || sceneKey(s) !== sceneKey(steps[i - 1]));
}

/** the first step that shows every number */
export function bothStep(ex: Example, things: Things): Step {
  const look = countLook(things);
  if (ex.op === "add" || ex.op === "sub") {
    // ice and fire are cubes; an animal keeps its own colours, the taken ones the colour of what is taken
    const iceFire = ex.op === "sub" && look === "cube";
    const tones = ex.op === "sub" ? ((iceFire ? ["ice", "fire"] : ["a", "take"]) as Tone[]) : ADD_TONES;
    const small = ex.terms.every((n) => n <= 2 * TEN) && look !== "cube";
    const widths = ex.terms.map((n) => (small ? groupWidth(n, look) : n >= HUNDRED ? placeWidth(n) : wallWidth(n)));
    // a group's width counts a block for its last thing; an animal or a food is narrower, so the groups stand closer by the difference and the empty ground between them is GAP
    // (it was 2.4 for rabbits, 24.12.2026)
    const gap = small ? GAP - (1 - sizeOf({ look })[0]) : GAP;
    let x = -(widths.reduce((s, w) => s + w, 0) + gap * (ex.terms.length - 1)) / 2;
    const all: Thing[] = [];
    const heads: Head[] = [];
    ex.terms.forEach((n, i) => {
      const part = small ? group(`n${i}_`, n, look, tones[i], x + 0.5, 0) : n >= HUNDRED ? placeValue(`n${i}_`, n, tones[i], x + 0.5, 0) : wallOf(`n${i}_`, n, tones[i], x);
      // a bar and a plate are of the colour of their number too: the ice, the fire, the paint of each number (sandbox-ideas «Сложение: две краски»)
      // each number has its own count: 10, 20 on its bars, then 21, 22 on its cubes
      let count = 0;
      all.push(...part.map((t) => ({ ...t, ...(t.look === "ten" || t.look === "hundred" ? { tone: tones[i] } : {}), num: (count += valueOf(t)) })));
      heads.push(head(iceFire ? (i === 0 ? "ice" : "fire") : i === 0 ? "first" : ex.op === "sub" ? "take" : "more", n, [x + widths[i] / 2, GROUND, 4]));
      x += widths[i] + gap;
    });
    return { things: all, say: { key: ex.op === "sub" && !iceFire ? "both.subGo" : `both.${ex.op}`, params: { a: ex.terms[0], b: ex.terms.slice(1).join(", ") } }, heads };
  }
  if (ex.op === "mul") {
    // a · b is a rows of b, as every wall of the sandbox; a row longer than ten is its bars lying and its cubes
    const [rows, per] = ex.terms.length === 2 && ex.terms[0] > WALL && ex.terms[1] <= WALL ? [ex.terms[1], ex.terms[0]] : [ex.terms[0], ex.terms.slice(1).reduce((s, n) => s * n, 1)];
    const tens = Math.floor(per / TEN);
    const ones = per % TEN;
    const x0 = -per / 2;
    const all: Thing[] = [];
    for (let r = 0; r < rows; r++) {
      const tone: Tone = r % 2 === 0 ? "a" : "b";
      for (let k = 0; k < tens; k++) all.push(thing(`n${r}_t${k}`, "ten", "ten", [x0 + TEN * k + TEN / 2, 1 + r, 0], { spin: Math.PI / 2 }));
      for (let j = 0; j < ones; j++) all.push(cube(`n${r}_o${j}`, tone, [x0 + TEN * tens + j + 0.5, 1 + r, 0]));
    }
    // 2 · 3 · 4 is two rows of 3 · 4, and the words say so
    const perSaid = ex.terms.length > 2 ? ex.terms.slice(1).join(" · ") : per;
    const heads = [head("rows", rows, [x0 - 2, GROUND, 2]), head("per", perSaid, [0, GROUND, 3])];
    return { things: all, say: { key: "both.mul", params: { rows, per: perSaid } }, heads };
  }
  // sharing: all there is in a pile, and in front of it the parts it is shared into (plates, or the animals given to)
  const [a, b] = ex.terms;
  const food = foodLook(things);
  // the pile of cubes stands as a wall, ten across, so the number on each is seen; food lies in rows, its numbers over it
  const pile =
    food === "cube"
      ? a >= HUNDRED
        ? placeValue("n_", a, "b", -placeWidth(a) / 2 + 0.5, PILE_Z)
        : Array.from({ length: a }, (_, k) => cube(`n${k}`, "b", wallCell(k, Math.min(a, TEN), 0, PILE_Z)))
      : group("n", a, food, "b", -groupWidth(a, food, TEN) / 2 + 0.5, PILE_Z - Math.floor((a - 1) / TEN), () => ({}), TEN);
  const apart = 2.4;
  const keeper = things === "blocks" ? "tile" : things === "cats" ? "cat" : "bunny";
  // the parts stand PARTS_GAP in front of the front row of the pile (at z 1.5 a tile stood 3 blocks from it, an animal more, and the two read as two scenes, 24.12.2026)
  const partsZ = PILE_Z + 0.5 + PARTS_GAP + sizeOf({ look: keeper })[2] / 2;
  const parts = Array.from({ length: b }, (_, j) =>
    thing(`nk${j}`, keeper, j % 2 === 0 ? "a" : "c", [(j - (b - 1) / 2) * apart, standing(keeper), partsZ], { value: 0 }),
  );
  const heads = [head("all", a, [-Math.min(a, TEN) / 2 - 2, GROUND, PILE_Z]), head("parts", b, [0, GROUND, 3.5])];
  return { things: [...pile, ...parts], say: { key: "both.div", params: { a, b } }, heads };
}
