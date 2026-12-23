import { GROUND, TILE_SIZE, type Look, type Thing } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { answerOf } from "../example";
import { foodLook, groupSpot, groupWidth, spacing, standing, thing, wallCell } from "../layout";
import type { Step, Things, Way } from "../steps";

/** share equally: 12 : 3, the cubes go one at a time to three towers in turn, and each has 4. with animals, 12 carrots to three rabbits. exact, up to eight shares of up to ten */
const SHARES = 8;
const EACH = 10;
const APART = 2.4;
const TOWERS_APART = 1.4;
const PILE_ROW = 10;
/** the pile of cubes stands four across, wider when it would stand higher than ten */
const pileWall = (a: number): number => Math.min(a, Math.max(4, Math.ceil(a / 10)));
const PILE_Z = -4;
const FOOD_STEP = 0.75;
const KEEPER_Z = -0.9;
const FOOD_Z = 0.5;

/** who is given to: a plate under a tower, or an animal (the apples go to rabbits too) */
const keeperLook = (things: Things): Look => (things === "cats" ? "cat" : "bunny");

export const way: Way = {
  id: "divShare",
  op: "div",
  rank: 1,
  things: true,
  fits: (ex) => ex.op === "div" && answerOf(ex).rest === 0 && ex.terms[1] <= SHARES && answerOf(ex).value <= EACH && ex.terms[1] > 1,
  steps(ex, things) {
    const [a, b] = ex.terms;
    const q = a / b;
    const blocks = things === "blocks";
    const look = foodLook(things);
    // towers of cubes stand nearer one another than animals: a tower is one block wide, and the camera comes nearer (24 : 4 on a phone)
    const apart = blocks ? TOWERS_APART : APART;
    const x = (j: number) => (j - (b - 1) / 2) * apart;
    const keepers: Thing[] = Array.from({ length: b }, (_, j) => (blocks ? thing(`k${j}`, "tile", "a", [x(j), standing("tile"), 0]) : thing(`k${j}`, keeperLook(things), j % 2 === 0 ? "a" : "c", [x(j), standing(keeperLook(things)), KEEPER_Z], { value: 0 })));
    /** where the k-th thing given to share j lies: on its tower, or in a line in front of its animal */
    const given = (j: number, k: number): Vec3 => (blocks ? [x(j), GROUND + TILE_SIZE[1] + 0.5 + k, 0] : [x(j), standing(look), FOOD_Z + k * FOOD_STEP]);
    const pileX = -groupWidth(a, look, PILE_ROW) / 2 + 0.5;
    const pileZ = PILE_Z - Math.floor((a - 1) / PILE_ROW) * spacing(look)[1];
    // cubes stand in a wall five across at the left of the towers, in their row, so the number on the face of each is seen (cubes lying in rows toward the viewer, or a wall behind
    // the towers, lay their numbers over one another: 24 : 4)
    const pile: Thing[] = Array.from({ length: a }, (_, i) => thing(`f${i}`, look, "b", blocks ? wallCell(i, pileWall(a), x(0) - 1.4 - (pileWall(a) - 1) / 2, 0) : groupSpot(i, look, pileX, pileZ, PILE_ROW)));
    const steps: Step[] = [
      { things: keepers, say: { key: "divShare.who", params: { b } } },
      { things: [...keepers, ...pile], say: { key: "divShare.pile", params: { a } } },
    ];
    // a round: each share gets the next one from the end of the pile, in turn
    let shown = pile;
    for (let r = 0; r < q; r++) {
      shown = shown.map((t) => {
        const i = Number(t.id.slice(1));
        const from = a - (r + 1) * b;
        if (i < from || i >= from + b) return t;
        const j = i - from;
        return { ...t, at: given(j, r), num: r + 1, order: j, group: j };
      });
      steps.push({ things: [...keepers, ...shown], say: { key: "divShare.round", params: { r: r + 1 } } });
    }
    steps.push({ things: [...keepers, ...shown.map((t) => ({ ...t, answer: true as const }))], say: { key: "divShare.end", params: { q } } });
    return steps;
  },
};
