import type { Thing } from "@/world/example/scene";
import { asAnswer, columnCell, columnsOf, cube, numbered, plain } from "../layout";
import type { Way } from "../steps";

/**
 * how many more: two numbers side by side in frames of ten, 15 of ice and 7 of fire, each ten of the second beside the same ten of the first. the lowest seven of both are pairs,
 * and melt together in a puff of steam; the ice that stands out of the first is left, 8. up to twenty
 */
const MOST = 20;
/** the second column of a pair stands this far right of the first; the pairs this far apart */
const BESIDE = 1.1;
const PAIR = 3;

export const way: Way = {
  id: "subCompare",
  op: "sub",
  rank: 2,
  fits: (ex) => ex.op === "sub" && ex.terms[0] <= MOST,
  steps(ex) {
    const [a, b] = ex.terms;
    const c = a - b;
    const x0 = -((columnsOf(a) - 1) * PAIR + BESIDE) / 2;
    // ice and fire (the owner, 23.12.2026, for every way of taking away): the first number of ice, the second of fire beside it, both from the first step
    const first: Thing[] = numbered(Array.from({ length: a }, (_, i) => cube(`a${i}`, "ice", columnCell(i, x0, 0, PAIR))));
    const second: Thing[] = numbered(Array.from({ length: b }, (_, i) => cube(`b${i}`, "fire", columnCell(i, x0 + BESIDE, 0, PAIR))));
    // each fire stands beside its ice: the pairs, one after another; then they are gone together in a puff of steam, and the ice that had no pair is the answer
    const pairs = [...first.slice(0, b).map((t, k) => ({ ...t, order: k })), ...second.map((t, k) => ({ ...t, order: k }))];
    // what is left goes down into the places of the pairs, so nothing hangs in the air
    const over = asAnswer(numbered(plain(first.slice(b)).map((t, k) => ({ ...t, at: columnCell(k, x0, 0, PAIR) }))));
    return [
      { things: [...first, ...second], say: { key: "subCompare.both", params: { a, b } } },
      { things: [...pairs, ...first.slice(b)], say: { key: "subCompare.same", params: { b } } },
      { things: over, say: { key: "subCompare.end", params: { c } }, leave: "steam" },
    ];
  },
};
