import type { Thing } from "@/world/example/scene";
import { asAnswer, cube, numbered, wallCell } from "../layout";
import type { Way } from "../steps";

/**
 * part and whole: a wall of ice 3 by 5 is 15; 7 of fire put out a window of 7 in a puff of steam, and the frame left is 8. for a number that is a wall of two to six rows of three
 * to ten
 */
const ROWS = [2, 6] as const;
const ACROSS = [3, 10] as const;
/**
 * a fire cube comes up against the front of its cube of the window, face to face. at 2.5 in front the fire hung in the air before the wall as high as the window, and its numbers
 * lay over the numbers of the ice below (48 − 23, the owner's list of 24.12.2026: "огонь стоит над льдом")
 */
const OUT = 1;

/** the wall a number makes: as many rows as can be, up to the blocks across a row; null when it makes none */
export function wallOf(n: number): { rows: number; across: number } | null {
  for (let rows = Math.min(ROWS[1], Math.floor(Math.sqrt(n))); rows >= ROWS[0]; rows--) {
    const across = n / rows;
    if (Number.isInteger(across) && across >= ACROSS[0] && across <= ACROSS[1]) return { rows, across };
  }
  return null;
}

export const way: Way = {
  id: "subWindow",
  op: "sub",
  rank: 6,
  fits: (ex) => ex.op === "sub" && wallOf(ex.terms[0]) !== null && ex.terms[1] < ex.terms[0],
  steps(ex) {
    const [a, b] = ex.terms;
    const c = a - b;
    const { rows, across } = wallOf(a) as { rows: number; across: number };
    // ice and fire (the owner, 23.12.2026): the wall is ice; the fire, as many as are taken, waits beside it from the first step, then each puts out a cube of the window
    const wall: Thing[] = Array.from({ length: a }, (_, i) => cube(`w${i}`, "ice", wallCell(i, across, 0, 0)));
    const fireX = across / 2 + 2 + (Math.min(b, across) - 1) / 2;
    const fire: Thing[] = numbered(Array.from({ length: b }, (_, j) => cube(`f${j}`, "fire", wallCell(j, Math.min(b, across), fireX, 0))));
    // the window: the cells nearest the middle of the wall under its top row, which stays whole over the window as a lintel, so the frame left is one piece (a window through
    // the whole height left two posts 3 blocks apart, 20 − 12, 24.12.2026); only a window larger than all under the top row takes from it. among cells as near, the higher and
    // the more in the middle first, so the window is even left and right
    const lintel = b <= a - across;
    const under = lintel ? wall.filter((t) => t.at[1] < rows) : wall;
    const mid = [0, 1 + ((lintel ? rows - 1 : rows) - 1) / 2];
    const dist = (t: Thing) => Math.hypot(t.at[0] - mid[0], t.at[1] - mid[1]);
    const near = [...under].sort((p, q) => dist(p) - dist(q) || q.at[1] - p.at[1] || Math.abs(p.at[0]) - Math.abs(q.at[0]) || p.at[0] - q.at[0]);
    const opening = new Set(near.slice(0, b).map((t) => t.id));
    const frame = wall.filter((t) => !opening.has(t.id));
    const pane = wall.filter((t) => opening.has(t.id));
    const numberedWall = numbered(wall);
    // the frame and the pane each keep their own count from the step they are marked, so no count goes off the picture
    const framed = numbered(frame);
    // each fire goes to the front of a cube of the window, one after another; then the pairs are gone in a puff of steam and the window is open
    // the wall keeps its count 1 … a while the fire comes; the frame is counted afresh once the window is gone
    const paneIds = new Map(pane.map((t, k) => [t.id, k] as const));
    const met = [...numberedWall.map((t) => (paneIds.has(t.id) ? { ...t, order: paneIds.get(t.id) as number } : t)), ...fire.map((t, k) => ({ ...t, at: [pane[k].at[0], pane[k].at[1], pane[k].at[2] + OUT] as const, order: k }))];
    return [
      { things: [...numberedWall, ...fire], say: { key: "subWindow.wall", params: { rows, across, a, b } } },
      // the fire comes up to the window and the pairs go in a puff of steam at once, as ice and fire meet in every way of taking away (subBorrow, subTake): a fire cube against its
      // cube of the window lays its number on the ice's, so the scene does not stand there
      { things: met, say: { key: "subWindow.mark", params: { b } }, auto: true },
      { things: framed, say: { key: "subWindow.out", params: { b } }, leave: "steam" },
      { things: asAnswer(framed), say: { key: "subWindow.end", params: { c, b } } },
    ];
  },
};
