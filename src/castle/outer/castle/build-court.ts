import { GRASS, TY, WX } from "./data";
import { blocked, inGarden, isLawn, near } from "./court";
import { bloom, bush, tree } from "./shapes";
import type { MatId, Piece, Plan, Put } from "./plan";

/**
 * the court (stage 17): the fountain, the two pink trees, the bushes and the blooms; and the ivy of stage 18 and the grass. the places that are chosen by chance
 * (the blooms, the ivy, the blades) are chosen from a generator with a seed, one that is given, so a test can make a thousand courts and look at each. nothing
 * is put where a block stands, where another thing stands, or where a garden will be.
 */

const BUSHES: readonly (readonly [number, number])[] = [[-9, 10], [9, 10], [-16, 1], [16, 1], [-11, -2], [11, -2], [-16, -9], [16, -9], [-4, 10], [4, 10], [-11, -10], [11, -10], [-16, -4], [16, -4], [-12, 10], [12, 10]];
const TREES: readonly (readonly [number, number, number])[] = [[-14, -2, 3], [14, -2, 3]];

/** a place the scattering of the court took: what it is, where, and how wide */
export type Taken = { kind: "tree" | "bush" | "bloom"; x: number; z: number; radius: number };

/** stage 17: the court */
export function buildYard(plan: Plan, rng: () => number): void {
  const put: Put = (m, x, y, z, sx, sy, sz, body) => plan.P(m, x, y, z, sx, sy, sz, body);
  plan.into("yard").as("fountain");
  // the prototype's ring (r 2.4, five blocks across and deep, the middle at z 8) fills the way from the gate to the vestibule's door, and leaves no room before the door for a child to come out on.
  // this rim has the same middle and is three blocks across and two and a half deep, a rim of three quarters of a block round a basin: a way of 0.9 goes round it on both sides, and a place to stand
  // lies between it and the porch
  const fz = FOUNTAIN_Z;
  const { x: rx, z: rz, rim } = FOUNTAIN_RIM;
  plan.P("trim", 0, TY, fz + rz / 2 - rim / 2, rx, 1, rim);
  plan.P("trim", 0, TY, fz - rz / 2 + rim / 2, rx, 1, rim);
  for (const s of [-1, 1]) plan.P("trim", s * (rx / 2 - rim / 2), TY, fz, rim, 1, rz - 2 * rim);
  plan.P("water", 0, TY - 0.4, fz, rx - 2 * rim, 1, rz - 2 * rim);
  plan.P("trim", 0, TY, fz, 0.7, 2.4, 0.7);
  plan.P("water", 0, TY + 2.4, fz, 1.3, 0.3, 1.3, false);
  for (const t of TREES) {
    plan.as(`tree.${t[0]}`);
    tree(put, t[0], t[1], t[2], "leafPink", TY);
    plan.occupy(t[0], t[1], 0.9);
  }
  BUSHES.forEach((b, i) => {
    if (isLawn(b[0], b[1]) && !inGarden(b[0], b[1], 6.3) && !plan.occupied(b[0], b[1], 1.1) && !near(plan, b[0], b[1])) {
      plan.occupy(b[0], b[1], 1);
      plan.as(`bush.${i}`);
      bush(put, b[0], TY, b[1], i % 4 > 1 ? "leafPink" : "hedge", i % 4 > 1 ? "white" : "pink");
    }
  });
  const heads: readonly MatId[] = ["pink", "white"];
  for (const b of bloomPlaces(plan, rng)) {
    plan.occupy(b.x, b.z, BLOOM_TAKES, "bloom");
    plan.as(`bloom.${b.i}`);
    bloom(put, b.x + b.dx, TY, b.z + b.dz, heads[b.i % 3 ? 0 : 1]);
  }
}

const FOUNTAIN_Z = 8;
const FOUNTAIN_RIM = { x: 3, z: 2.5, rim: 0.75 } as const;
const BLOOM_TAKES = 0.25;
/** the round of a garden, with its hedge and its lamps at the corners, which nothing of the court's is scattered in (the prototype kept 4.8 for blooms and 3.1 for blades, and its lamps stand 5.4 out) */
const GARDEN_KEPT = 6.2;

/** where the court's blooms stand: the whole block, the little shift in it, and the number of the try (it gives the colour). nothing stands on a block, in a garden, off the lawn or on another bloom or thing */
export function bloomPlaces(plan: Plan, rng: () => number): { i: number; x: number; z: number; dx: number; dz: number }[] {
  const out: { i: number; x: number; z: number; dx: number; dz: number }[] = [];
  for (let i = 0; i < 40; i++) {
    const x = (rng() < 0.5 ? -1 : 1) * (9 + Math.floor(rng() * 7));
    const z = -2 + Math.floor(rng() * 12);
    const dx = rng() * 0.4;
    const dz = rng() * 0.4;
    if (!isLawn(x, z) || inGarden(x, z, GARDEN_KEPT) || plan.occupied(x, z, 0.6, "bloom") || plan.isSolid(x, TY, z)) continue;
    if (out.some((o) => Math.hypot(x - o.x, z - o.z) < BLOOM_TAKES + 0.6)) continue;
    out.push({ i, x, z, dx, dz });
  }
  return out;
}

/** the places of the ivy on the front wall: x, the row of its foot, and whether it has a flower; not in front of the gate towers, never twice in one place */
export function ivyPlaces(rng: () => number): (readonly [number, number, boolean])[] {
  const out: (readonly [number, number, boolean])[] = [];
  const done = new Set<string>();
  for (let i = 0; i < 46; i++) {
    const vx = -WX + 2 + Math.floor(rng() * (2 * WX - 3));
    const vy = TY + Math.floor(rng() * 5);
    if (Math.abs(vx) < 7) continue;
    if (done.has(`${vx},${vy}`)) continue;
    done.add(`${vx},${vy}`);
    out.push([vx, vy, rng() < 0.5]);
  }
  return out;
}

/** one blade of grass: where its foot is, how tall, how it leans (about x, about y, about z), and its shade from 0 to 1 */
export type Blade = { at: readonly [number, number, number]; height: number; lean: readonly [number, number, number]; shade: number };

/**
 * the blades of grass: `court` on the lawn of the court and `around` on the ground round the castle. a blade is not put on a block, a path, a garden, the bridge's approach,
 * the moat, an annex or another taken place (the prototype's isLawn, inGarden, blocked, occ). they are given by the plan's taken places, so call this when the plan is whole.
 */
export function bladesOf(plan: Plan, rng: () => number): Blade[] {
  const { court, around } = GRASS;
  const inBlock = blocksOf(plan);
  const out: Blade[] = [];
  let guard = 0;
  const limit = (court + around) * 40;
  const make = (x: number, z: number, y: number): void => {
    const height = 0.22 + rng() * 0.5;
    out.push({ at: [x, y, z], height, lean: [(rng() - 0.5) * 0.5, rng() * 3.14, (rng() - 0.5) * 0.5], shade: rng() });
  };
  while (out.length < court && guard++ < limit) {
    const x = (rng() * 2 - 1) * (WX - 0.6);
    const z = (rng() * 2 - 1) * (12 - 0.6);
    if (!isLawn(Math.round(x), Math.round(z)) || inGarden(x, z, GARDEN_KEPT) || plan.occupied(x, z, 0.1) || inBlock(x, z, TY)) continue;
    make(x, z, TY);
  }
  guard = 0;
  while (out.length < court + around && guard++ < limit) {
    const x = (rng() * 2 - 1) * GRASS.x;
    const z = GRASS.z0 + rng() * (GRASS.z1 - GRASS.z0);
    if (blocked(x, z, 0.25) || plan.occupied(x, z, 0.1) || inBlock(x, z, 0)) continue;
    make(x, z, 0);
  }
  return out;
}

const index = new WeakMap<Plan, (x: number, z: number, y: number) => boolean>();

/** whether a point of the ground at height y is inside a block the castle has (a solid piece that rises above y): a blade is not put there, whatever its place is called */
function blocksOf(plan: Plan): (x: number, z: number, y: number) => boolean {
  const known = index.get(plan);
  if (known) return known;
  const cells = new Map<string, Piece[]>();
  for (const p of plan.pieces) {
    if (!p.body) continue;
    for (let x = Math.floor(p.at[0] - p.size[0] / 2); x <= Math.floor(p.at[0] + p.size[0] / 2); x++) {
      for (let z = Math.floor(p.at[2] - p.size[2] / 2); z <= Math.floor(p.at[2] + p.size[2] / 2); z++) {
        const key = `${x},${z}`;
        const list = cells.get(key);
        if (list) list.push(p);
        else cells.set(key, [p]);
      }
    }
  }
  const stands = (x: number, z: number, y: number): boolean =>
    (cells.get(`${Math.floor(x)},${Math.floor(z)}`) ?? []).some(
      (p) => Math.abs(x - p.at[0]) < p.size[0] / 2 && Math.abs(z - p.at[2]) < p.size[2] / 2 && p.at[1] + p.size[1] > y + BLADE_ROOM && p.at[1] < y + BLADE_TALL,
    );
  index.set(plan, stands);
  return stands;
}

/** a block that ends within this of the foot of a blade is under it, not round it; a block that begins within this above is over it */
const BLADE_ROOM = 0.01;
const BLADE_TALL = 0.72;
