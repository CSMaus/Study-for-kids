import { makeRng } from "@/world/rng";
import { EDGE, PILLAR, PILLARS, PLATFORM, ROOT, SLIT } from "./data";

/**
 * the ribs of the vault as numbers: big roots that run under it, and none of them is a straight beam. they come out of three knots (the root one goes up by, in the corner over the
 * platform; the slit the beam comes in by; a knot in the far north-east corner) and fan out from each, every root bending its own way as it goes, thick at its knot and thinner toward
 * its end, till it meets a wall; there it comes down the wall (roots.ts lays the bodies, sheets.ts paints it on down). a root is a row of short lengths, each turned a little from the
 * last. the same seed gives the same roots; nothing here draws.
 */

/** a point of a rib under the vault: where it is on the plan, how far along the rib, the width of the rib there, and how far it hangs under the vault */
export type RibPoint = { x: number; z: number; along: number; wide: number; hang: number };
/** a rib: the points it goes by (the last may be past a wall: the rib is cut there), and where it meets a wall, if it comes down one */
export type Rib = { points: readonly RibPoint[]; hit: WallHit | null };
/** where a rib meets a wall: the wall, the place along it (x on the north and south walls, z on the west and east ones), and the width of the rib there */
export type WallHit = { wall: "n" | "s" | "w" | "e"; at: number; wide: number };

/**
 * a knot: where it is, how far from it its roots begin, and the ways they leave it by (0 is east, a quarter turn is south). the roots of the one at the root up begin past the
 * platform and come out of the vault slowly: the camera of one who has just come in is under that corner
 */
const KNOTS: readonly { x: number; z: number; clear: number; ways: readonly number[]; seed: number }[] = [
  { x: ROOT.x + 0.3, z: ROOT.z - 0.3, clear: 7.5, ways: [-1.42, -1.02, -0.62, -0.2], seed: 5 },
  { x: (SLIT.x0 + SLIT.x1) / 2, z: (SLIT.z0 + SLIT.z1) / 2, clear: 1.9, ways: [Math.PI + 0.3, -2.25, -1.55, -0.85, -0.12], seed: 19 },
  // (its roots begin past the great root that stands in that corner)
  { x: EDGE.east - 1.2, z: EDGE.north + 1.2, clear: 2.6, ways: [2.7, 2.25, 1.8], seed: 41 },
];
/** a length of a root, the longest a root is, its width at its knot (least and most), how much thinner it is at its far end, how much it turns at a step (the most), and how far it hangs for its width */
const ROOT_WAY = { step: 1.3, most: 36, wide: [0.65, 1.05], thin: 0.45, turn: 0.15, hang: 0.8 } as const;

/** a great root of a far corner stands from the floor to the vault: no rib runs into it, a rib that comes this near its trunk ends there */
const BY_PILLAR = 0.9;
const byPillar = (x: number, z: number): boolean => PILLARS.some(([px, pz]) => Math.abs(x - px) < PILLAR.side + BY_PILLAR && Math.abs(z - pz) < PILLAR.side + BY_PILLAR);

function grow(): Rib[] {
  const ribs: Rib[] = [];
  for (const knot of KNOTS) {
    const rng = makeRng(knot.seed);
    for (const way of knot.ways) {
      let run: RibPoint[] = [];
      const close = (hit: WallHit | null): void => {
        if (run.length > 1) ribs.push({ points: run, hit });
        run = [];
      };
      const wide0 = ROOT_WAY.wide[0] + rng() * (ROOT_WAY.wide[1] - ROOT_WAY.wide[0]);
      // each root curls one way all along, and sways besides
      const [curl, sway, beat] = [(rng() - 0.5) * ROOT_WAY.turn, 0.06 + rng() * 0.08, 0.5 + rng() * 0.7];
      let [x, z, angle, along] = [knot.x + Math.cos(way) * knot.clear, knot.z + Math.sin(way) * knot.clear, way, 0];
      while (along < ROOT_WAY.most) {
        const wide = wide0 * (1 - (1 - ROOT_WAY.thin) * (along / ROOT_WAY.most));
        angle += curl + Math.sin(along * beat) * sway;
        const [nx, nz] = [x + Math.cos(angle) * ROOT_WAY.step, z + Math.sin(angle) * ROOT_WAY.step];
        // (no rib lies over the platform and 3 blocks round it: seen from under, there, a few of them were a frame of beams)
        const [mx, mz] = [(x + nx) / 2, (z + nz) / 2];
        const byPlatform = mx < EDGE.west + PLATFORM.wide + 3 && mz > EDGE.south - PLATFORM.deep - 3;
        const point = (px: number, pz: number, at: number): RibPoint => ({ x: px, z: pz, along: at, wide, hang: wide * ROOT_WAY.hang * Math.min(1, 0.25 + at / 6) });
        if (byPillar(nx, nz)) break;
        if (byPlatform) close(null);
        else {
          if (run.length === 0) run.push(point(x, z, along));
          run.push(point(nx, nz, along + ROOT_WAY.step));
        }
        [x, z, along] = [nx, nz, along + ROOT_WAY.step];
        const wall = z < EDGE.north ? "n" : z > EDGE.south ? "s" : x < EDGE.west ? "w" : x > EDGE.east ? "e" : null;
        if (!wall) continue;
        const at = wall === "n" || wall === "s" ? x : z;
        // (no root comes down a wall over the platform and the head of the stair: one walks there)
        const overPlatform = (wall === "s" && at < EDGE.west + PLATFORM.wide + 2) || (wall === "w" && at > EDGE.south - PLATFORM.deep - 1);
        const edge = wall === "n" || wall === "s" ? EDGE.east : EDGE.south;
        close(!overPlatform && Math.abs(at) < edge - 1 ? { wall, at, wide } : null);
        break;
      }
      close(null);
    }
  }
  return ribs;
}

export const RIBS: readonly Rib[] = grow();
