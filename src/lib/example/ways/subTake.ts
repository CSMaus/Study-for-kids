import type { Thing } from "@/world/example/scene";
import { asAnswer, countLook, cube, groupSpot, groupWidth, numbered, plain, toned, wallCell } from "../layout";
import type { Step, Way } from "../steps";

/** what was there, and what was taken: a wall of 15 of ice and 7 of fire, each fire puts out an ice in a puff of steam, eight of ice are left. animals walk away. up to twenty */
const MOST = 20;
const ROW = 5;
/** how far the animals that are taken step forward before they walk away */
const STEP_OUT = 1.5;
/** the middles of the wall of ice and of the wall of fire, left and right of the middle */
const APART = 3.5;

export const way: Way = {
  id: "subTake",
  op: "sub",
  rank: 1,
  things: true,
  fits: (ex) => ex.op === "sub" && ex.terms[0] <= MOST,
  steps(ex, things) {
    const [a, b] = ex.terms;
    const c = a - b;
    const look = countLook(things);
    const blocks = things === "blocks";
    const x0 = -groupWidth(a, look) / 2 + 0.5;
    if (blocks) {
      // ice and fire (the owner, 23.12.2026, for every way of taking away): a wall of ice and a wall of fire beside it, each with its count; each fire cube goes to the front of an
      // ice cube from the top of the wall, and the two are gone together in a puff of steam; the ice that is left is the answer
      const ice: Thing[] = Array.from({ length: a }, (_, i) => cube(`s${i}`, "ice", wallCell(i, ROW, -APART, 0), { num: i + 1 }));
      const fire: Thing[] = Array.from({ length: b }, (_, j) => cube(`f${j}`, "fire", wallCell(j, ROW, APART, 0), { num: j + 1 }));
      // the fire j meets the ice from the top down: the last ice put is the first met. a fire cube stands on top of its ice cube, so both numbers are seen (a fire cube in front of
      // its ice cube lay its number over the ice's), and so the ice meets the fire a row at a time, from the top row down; each row goes in a puff of steam before the next
      const iceOf = (j: number) => ice[a - 1 - j];
      // the last fire meets the last ice, so the fire that waits keeps its count from 1
      const fireOf = (j: number) => fire[b - 1 - j];
      const rowOf = (i: number) => Math.floor(i / ROW);
      const steps: Step[] = [{ things: [...ice, ...fire], say: { key: "subTake.ice", params: { a, b } } }];
      let iceLeft = ice;
      let fireLeft = fire;
      for (let row = rowOf(a - 1); row >= rowOf(c); row--) {
        const pairs = Array.from({ length: b }, (_, j) => j).filter((j) => rowOf(a - 1 - j) === row);
        const iceIds = new Set(pairs.map((j) => iceOf(j).id));
        const fireIds = new Set(pairs.map((j) => fireOf(j).id));
        const met: Thing[] = [
          ...iceLeft.map((t) => (iceIds.has(t.id) ? { ...t, order: a - 1 - Number(t.id.slice(1)) } : t)),
          ...fireLeft.map((t) => {
            if (!fireIds.has(t.id)) return t;
            const j = b - 1 - Number(t.id.slice(1));
            return { ...t, at: [iceOf(j).at[0], iceOf(j).at[1] + 1, iceOf(j).at[2]] as const, order: j };
          }),
        ];
        steps.push({ things: met, say: { key: "subTake.meet", params: { b } } });
        iceLeft = iceLeft.filter((t) => !iceIds.has(t.id));
        fireLeft = fireLeft.filter((t) => !fireIds.has(t.id));
        steps.push({ things: [...iceLeft, ...fireLeft], say: { key: "subTake.steam", params: { b } }, leave: "steam" });
      }
      const kept = numbered(plain(ice.slice(0, c)));
      return [...steps, { things: asAnswer(kept), say: { key: "subTake.end", params: { c } } }];
    }
    const all: Thing[] = Array.from({ length: a }, (_, i) => (blocks ? cube(`s${i}`, "a", wallCell(i, ROW, 0, 0), { num: i + 1 }) : { id: `s${i}`, look, tone: "a", at: groupSpot(i, look, x0, 0), num: i + 1 }));
    // the last ones put are the ones taken: the top of the wall, the back of the group
    // what stays keeps its count, and what is taken is counted on its own, so no count goes off the picture between two steps
    const kept = numbered(plain(all.slice(0, c)));
    const taken = numbered(plain(all.slice(c))).map((t, i) => ({ ...t, order: b - 1 - i }));
    // blocks are marked by their colour; animals keep theirs, so they step forward out of the group, and the new count is over the ones that stepped out
    const marked = blocks ? toned(taken, "take") : taken.map((t) => ({ ...t, at: [t.at[0], t.at[1], t.at[2] + STEP_OUT] as const }));
    return [
      { things: all, say: { key: "subTake.all", params: { a } } },
      { things: [...kept, ...marked], say: { key: "subTake.mark", params: { b } } },
      { things: kept, say: { key: blocks ? "subTake.gone" : "subTake.left", params: { b, c } }, leave: blocks ? "burst" : "walk" },
      { things: asAnswer(kept), say: { key: "subTake.end", params: { c } } },
    ];
  },
};
