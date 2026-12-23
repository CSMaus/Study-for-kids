import { GROUND, type Thing, type Tone } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { cube, thing } from "../layout";
import type { Way } from "../steps";

/** scales: 15 on one pan, 7 on the other. how many to add so they are level? cubes are put on the lighter pan until the beam stands straight. up to twenty */
const MOST = 20;
const PIVOT_HIGH = 2.9;
const STAND: Vec3 = [0.6, PIVOT_HIGH - GROUND, 0.6];
const BEAM: Vec3 = [12, 0.35, 0.6];
const PAN: Vec3 = [4.3, 0.25, 1.5];
const PAN_POST: Vec3 = [0.3, 0.6, 0.3];
/** how far the beam leans for each cube of difference, and at most */
const LEAN = 0.05;
const LEAN_MOST = 0.22;
/** four cubes to a layer, so twenty are five layers and the scales stay lower than ten blocks */
const PER_LAYER = 4;

const leanOf = (left: number, right: number): number => Math.max(-LEAN_MOST, Math.min(LEAN_MOST, (left - right) * LEAN));

/** the scales leaning by the cubes on them: the stand, the beam, the two pans on their posts, and the cubes of each pan in layers of four */
function scales(left: number, right: readonly { tone: Tone; id: string; answer?: true }[], lean: number): Thing[] {
  const half = BEAM[0] / 2 - PAN[0] / 2 + 0.2;
  // the beam turns about the pivot: a heavier left pan (a lean above 0) goes down
  const end = (side: -1 | 1): Vec3 => [side * half * Math.cos(lean), PIVOT_HIGH + side * half * Math.sin(lean), 0];
  const out: Thing[] = [thing("stand", "plank", "wood", [0, GROUND + STAND[1] / 2, 0], { size: STAND }), thing("beam", "plank", "wood", [0, PIVOT_HIGH, 0], { size: BEAM, spin: lean })];
  const pan = (side: -1 | 1, list: readonly { tone: Tone; id: string; answer?: true }[], name: string) => {
    const [x, y] = end(side);
    const top = y + BEAM[1] / 2 + PAN_POST[1];
    out.push(thing(`${name}post`, "plank", "wood", [x, y + BEAM[1] / 2 + PAN_POST[1] / 2, 0], { size: PAN_POST }));
    out.push(thing(`${name}pan`, "plank", "wood", [x, top + PAN[1] / 2, 0], { size: PAN }));
    list.forEach((c, k) => out.push(cube(c.id, c.tone, [x + (k % PER_LAYER) - (PER_LAYER - 1) / 2, top + PAN[1] + 0.5 + Math.floor(k / PER_LAYER), 0], c.answer ? { answer: true } : {})));
  };
  // ice and fire (the owner, 23.12.2026): the whole on the left is ice, what is taken on the right is fire, what is put to it to make it level is ice again, the answer
  pan(-1, Array.from({ length: left }, (_, i) => ({ id: `l${i}`, tone: "ice" as const })), "l");
  pan(1, right, "r");
  return out;
}

const numberFrom = (things: Thing[], prefix: string): Thing[] => {
  let n = 0;
  return things.map((t) => (t.id.startsWith(prefix) && t.look === "cube" ? { ...t, num: ++n } : t));
};

export const way: Way = {
  id: "subScales",
  op: "sub",
  rank: 5,
  fits: (ex) => ex.op === "sub" && ex.terms[0] <= MOST && ex.terms[1] < ex.terms[0],
  steps(ex) {
    const [a, b] = ex.terms;
    const c = a - b;
    const right = Array.from({ length: b }, (_, i) => ({ id: `r${i}`, tone: "fire" as const }));
    const added = Array.from({ length: c }, (_, i) => ({ id: `x${i}`, tone: "ice" as const, answer: true as const }));
    const heavy = leanOf(a, 0);
    const leaning = leanOf(a, b);
    // every heap keeps its count on every step: the left, the right, and what is put on
    const counted = (things: Thing[]): Thing[] => numberFrom(numberFrom(numberFrom(things, "l"), "r"), "x");
    return [
      { things: counted(scales(a, [], heavy)), say: { key: "subScales.left", params: { a } } },
      { things: counted(scales(a, right, heavy)), say: { key: "subScales.right", params: { b } }, auto: true },
      { things: counted(scales(a, right, leaning)), say: { key: "subScales.right", params: { b } } },
      { things: counted(scales(a, [...right, ...added], leaning)), say: { key: "subScales.add", params: { c } }, auto: true },
      { things: counted(scales(a, [...right, ...added], 0)), say: { key: "subScales.end", params: { c } } },
    ];
  },
};
