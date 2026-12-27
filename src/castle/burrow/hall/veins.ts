import { makeRng } from "@/world/rng";

/**
 * the three veins of crystal of the hall as numbers: each is a broken crack in a wall and no straight line. it goes from its one end to its other in five to eight links of a block
 * or two, each link aside of the last and of its own width (0.15 to 0.3 of a block); two or three short offshoots leave it at its bends; and at two or three bends a little druse of
 * crystals stands out of the wall. the sheet of the wall paints it (sheets.ts), its light and its druses are laid by the same numbers (life.ts). the same seed gives the same vein.
 */

export type VeinWall = "n" | "w" | "e";
/** a place on a wall: along it (x on the north wall, z on the west and the east ones) and a height */
export type OnWall = readonly [number, number];
export type VeinLink = { from: OnWall; to: OnWall; wide: number };
export type Vein = { wall: VeinWall; links: readonly VeinLink[]; offshoots: readonly VeinLink[]; druses: readonly OnWall[]; phase: number };

const ENDS: readonly { wall: VeinWall; from: OnWall; to: OnWall; seed: number }[] = [
  { wall: "n", from: [-7, 1.2], to: [0.5, 9.5], seed: 3 },
  { wall: "w", from: [4, -1.2], to: [-3.5, 6.5], seed: 11 },
  { wall: "e", from: [-9.5, 2], to: [-1, 10.5], seed: 29 },
];
/** about how long a link is, how far a bend stands aside of the straight way (least and most), how wide a link is (least and most), how long and how wide an offshoot is */
const LINK = { long: 1.6, aside: [0.2, 0.55], wide: [0.15, 0.3], shoot: [0.6, 1.2], shootWide: 0.13 } as const;

function veinOf(end: (typeof ENDS)[number], n: number): Vein {
  const rng = makeRng(end.seed);
  const [da, dy] = [end.to[0] - end.from[0], end.to[1] - end.from[1]];
  const long = Math.hypot(da, dy);
  const count = Math.max(5, Math.min(8, Math.round(long / LINK.long)));
  const bends: OnWall[] = [end.from];
  for (let i = 1; i < count; i++) {
    const t = (i + (rng() - 0.5) * 0.4) / count;
    const aside = (i % 2 ? 1 : -1) * (LINK.aside[0] + rng() * (LINK.aside[1] - LINK.aside[0]));
    bends.push([end.from[0] + da * t - (dy / long) * aside, end.from[1] + dy * t + (da / long) * aside]);
  }
  bends.push(end.to);
  const links = bends.slice(1).map((to, i): VeinLink => ({ from: bends[i], to, wide: LINK.wide[0] + rng() * (LINK.wide[1] - LINK.wide[0]) }));
  // the offshoots and the druses are at bends of their own: an offshoot leaves its bend aside of the way the vein goes on by
  const inner = bends.slice(1, -1);
  const offshoots = [0, 2, 4].filter((k) => k < inner.length).map((k): VeinLink => {
    const turn = Math.atan2(dy, da) + (k % 4 ? -1 : 1) * (0.8 + rng() * 0.5);
    const far = LINK.shoot[0] + rng() * (LINK.shoot[1] - LINK.shoot[0]);
    return { from: inner[k], to: [inner[k][0] + Math.cos(turn) * far, inner[k][1] + Math.sin(turn) * far], wide: LINK.shootWide };
  });
  const druses = [1, 3, 5].filter((k) => k < inner.length).map((k) => inner[k]);
  return { wall: end.wall, links, offshoots, druses, phase: n * 2.1 };
}

export const VEINS: readonly Vein[] = ENDS.map(veinOf);
