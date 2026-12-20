import type { Rect } from "@/world/guest";
import { MOAT_WATER } from "../castle/data";
import { CASTLE_AT } from "../place";
import { BANK, BRIDGE, BRIDGES, FOOTPRINT, RIVER, type Vec3 } from "./data";

/**
 * the river of the site and its bridges, as numbers: where the water is, what a bridge is made of and where one walks on it, the ground beyond the site that the world is told to keep
 * clear for the river, and the lawn with the channels cut out of it. nothing here draws: the water is drawn by outer/water.ts, the planks and posts by site.ts with the benches' wood.
 */

/** a box of a bridge: its middle on the ground, its foot above the ground, its size */
export type BridgePiece = { name: string; mat: "plank" | "log"; at: Vec3; size: Vec3 };
/** a rail of a bridge as the walk meets it: the ground it stands over, from its foot to its top */
export type BridgeRail = { box: Rect; foot: number; top: number };
export type Bridge = {
  name: string;
  /** the ground the deck lies over: the water under it and a block of each bank */
  deck: Rect;
  /** the top of the deck above the ground: a floor that is climbed as a step */
  top: number;
  pieces: BridgePiece[];
  rails: BridgeRail[];
};

const HALF = 0.5;

/** whether a point of the ground is in the water of the river (an edge is not) */
export const inRiver = (x: number, z: number): boolean => RIVER.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);

/** how much of a piece of ground is water of the river: the ground they share, in square blocks */
export const wetArea = (box: Rect): number => RIVER.reduce((sum, r) => sum + Math.max(0, Math.min(box.x1, r.x1) - Math.max(box.x0, r.x0)) * Math.max(0, Math.min(box.z1, r.z1) - Math.max(box.z0, r.z0)), 0);

/** the bridges: the boards of the deck laid across the way one walks, three posts at each side over the water and two rails between them */
export function bridgesOf(): Bridge[] {
  return BRIDGES.map((b) => {
    const deck: Rect = { x0: b.x[0] - HALF, x1: b.x[1] + HALF, z0: b.z[0] - HALF, z1: b.z[1] + HALF };
    const middle = (deck.x0 + deck.x1) / 2;
    const pieces: BridgePiece[] = [];
    for (let z = b.z[0]; z <= b.z[1]; z++) pieces.push({ name: `board.${z}`, mat: "plank", at: [middle, BRIDGE.top - BRIDGE.thick, z], size: [deck.x1 - deck.x0 + 2 * BRIDGE.over, BRIDGE.thick, BRIDGE.board] });
    // the rails stand over the water, between the two banks: the ends of the deck, which lie on the banks, are open
    const [post, high] = [BRIDGE.post[0], BRIDGE.post[1]];
    const [from, to] = [deck.z0 + BANK + post / 2, deck.z1 - BANK - post / 2];
    const rails: BridgeRail[] = [];
    for (const side of [-1, 1] as const) {
      const x = side === -1 ? deck.x0 + post / 2 : deck.x1 - post / 2;
      [from, (from + to) / 2, to].forEach((z, n) => pieces.push({ name: `post.${side}.${n}`, mat: "log", at: [x, BRIDGE.top, z], size: [post, high - BRIDGE.top, BRIDGE.post[2]] }));
      BRIDGE.rails.forEach((y, n) => pieces.push({ name: `rail.${side}.${n}`, mat: "log", at: [x, y - BRIDGE.rail / 2, (from + to) / 2], size: [BRIDGE.rail, BRIDGE.rail, to - from] }));
      rails.push({ box: { x0: x - post / 2, x1: x + post / 2, z0: from - post / 2, z1: to + post / 2 }, foot: BRIDGE.top, top: high });
    }
    return { name: b.name, deck, top: BRIDGE.top, pieces, rails };
  });
}

/** a rectangle with others cut out of it, as rectangles that lie side by side: the lawn with the channels of the water cut out */
export function cut(whole: Rect, holes: readonly Rect[]): Rect[] {
  const inside = holes.filter((h) => h.x0 < whole.x1 && h.x1 > whole.x0 && h.z0 < whole.z1 && h.z1 > whole.z0);
  const edges = (lo: number, hi: number, list: readonly number[]): number[] => [...new Set([lo, hi, ...list.filter((v) => v > lo && v < hi)])].sort((a, b) => a - b);
  const xs = edges(whole.x0, whole.x1, inside.flatMap((h) => [h.x0, h.x1]));
  const zs = edges(whole.z0, whole.z1, inside.flatMap((h) => [h.z0, h.z1]));
  const holed = (x: number, z: number): boolean => inside.some((h) => x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1);
  const out: Rect[] = [];
  /** the stretches of a band that are open, each with the piece it is growing downward */
  let open = new Map<string, Rect>();
  for (let j = 0; j + 1 < zs.length; j++) {
    const next = new Map<string, Rect>();
    for (let i = 0; i + 1 < xs.length; ) {
      if (holed((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2)) {
        i++;
        continue;
      }
      let k = i;
      while (k + 1 < xs.length - 1 && !holed((xs[k + 1] + xs[k + 2]) / 2, (zs[j] + zs[j + 1]) / 2)) k++;
      const key = `${xs[i]},${xs[k + 1]}`;
      const grown = open.get(key);
      if (grown) grown.z1 = zs[j + 1];
      const piece = grown ?? { x0: xs[i], x1: xs[k + 1], z0: zs[j], z1: zs[j + 1] };
      if (!grown) out.push(piece);
      next.set(key, piece);
      i = k + 1;
    }
    open = next;
  }
  return out;
}

/** the water of the moat in the blocks of the world */
export const moatInWorld = (): Rect[] => MOAT_WATER.map((r) => ({ x0: CASTLE_AT.x + r.x0, x1: CASTLE_AT.x + r.x1, z0: CASTLE_AT.z + r.z0, z1: CASTLE_AT.z + r.z1 }));

/**
 * the ground of the river that lies beyond the ground of the site (its two ends, which run to the edges of the lawn), with its banks: the world is told to keep its own trees, bushes,
 * flowers and animals off it, as it keeps them off the site
 */
export function riverGround(): Rect[] {
  return RIVER.flatMap((r) => cut({ x0: r.x0 - BANK, x1: r.x1 + BANK, z0: r.z0 - BANK, z1: r.z1 + BANK }, [FOOTPRINT]));
}
