import type { PartId } from "./data";
import type { MatId, Plan, Put } from "./plan";

/**
 * the figures of the prototype ("фигуры"): a ring of blocks, a disc, a cone for a roof, a tree, a bush, a bloom, a tower. each places blocks
 * with the function it is given, so the same figure serves the castle and an annex that was written for the other side.
 */

/** the three lamps of the prototype that shine gold, pink and blue, in turn */
export const GLOWS: readonly MatId[] = ["glow", "glowPink", "glowBlue"];

/** a ring of blocks at distance from r - 0.85 to r + 0.35 of the middle, from the floor y0 to y1; `pick` may name another material for a block */
export function ring(put: Put, mat: MatId, cx: number, cz: number, r: number, y0: number, y1: number, pick?: (x: number, y: number, z: number) => MatId | null): void {
  const R = Math.ceil(r) + 1;
  for (let y = y0; y < y1; y++) {
    for (let x = -R; x <= R; x++) {
      for (let z = -R; z <= R; z++) {
        const d = Math.hypot(x, z);
        if (d <= r + 0.35 && d > r - 0.85) put(pick ? (pick(x, y, z) ?? mat) : mat, cx + x, y, cz + z);
      }
    }
  }
}

/** a disc of blocks of radius r + 0.35 in one layer */
export function disc(put: Put, mat: MatId, cx: number, cz: number, r: number, y: number): void {
  const R = Math.ceil(r) + 1;
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) if (Math.hypot(x, z) <= r + 0.35) put(mat, cx + x, y, cz + z);
}

/** a cone of H layers, hollow, with a gold spike and a gold ball on its point */
export function cone(put: Put, mat: MatId, cx: number, cz: number, r: number, y0: number, H: number): void {
  for (let k = 0; k < H; k++) {
    const rr = (r + 1) * (1 - k / H);
    const R = Math.ceil(rr) + 1;
    for (let x = -R; x <= R; x++) {
      for (let z = -R; z <= R; z++) {
        const d = Math.hypot(x, z);
        if (d <= rr + 0.35 && (rr < 1.6 || d > rr - 1.5)) put(mat, cx + x, y0 + k, cz + z);
      }
    }
  }
  put("gold", cx, y0 + H, cz, 0.4, 1.6, 0.4);
  put("gold", cx, y0 + H + 1.6, cz, 0.7, 0.7, 0.7);
}

/** a tree: a trunk of h logs and a crown of leaves */
export function tree(put: Put, x: number, z: number, h: number, leaf: MatId, y0: number): void {
  for (let y = 0; y < h; y++) put("log", x, y0 + y, z);
  for (let a = -1; a <= 1; a++) {
    for (let b = -1; b <= 1; b++) {
      put(leaf, x + a, y0 + h, z + b);
      if (Math.abs(a) + Math.abs(b) < 2) put(leaf, x + a, y0 + h + 1, z + b);
    }
  }
  put(leaf, x, y0 + h + 2, z);
}

const BUSH_FLOWERS: readonly (readonly [number, number, number])[] = [[0.66, 0.5, 0.2], [-0.3, 1, 0.5], [0.4, 1.1, -0.4], [-0.66, 0.4, -0.2]];

/** a bush is no solid: the hero walks through it, in the court as in the village (the owner's word of 23.12.2026) */
const BUSH_BODY = false;

/** a bush of four lumps with four little flowers on it, walked through */
export function bush(put: Put, x: number, y: number, z: number, leaf: MatId, flower: MatId): void {
  put(leaf, x, y, z, 1.3, 0.8, 1.3, BUSH_BODY);
  put(leaf, x + 0.35, y + 0.55, z - 0.15, 0.9, 0.6, 0.9, BUSH_BODY);
  put(leaf, x - 0.4, y + 0.45, z + 0.3, 0.75, 0.55, 0.75, BUSH_BODY);
  put(leaf, x + 0.05, y + 0.95, z + 0.05, 0.55, 0.45, 0.55, BUSH_BODY);
  for (const d of BUSH_FLOWERS) put(flower, x + d[0], y + d[1], z + d[2], 0.16, 0.16, 0.16, BUSH_BODY);
}

/** a flower: a thin stem and a head */
export function bloom(put: Put, x: number, y: number, z: number, head: MatId): void {
  put("stem", x, y, z, 0.1, 0.4, 0.1);
  put(head, x, y + 0.4, z, 0.34, 0.3, 0.34);
}

const SIDES: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const TOP_OF = 0.7071;

export type TowerOptions = {
  /** the roof's material */
  roof: MatId;
  /** no flag on the point: a glowing ball instead (the little towers of the bedroom and the music room) */
  noflag?: boolean;
  /** the colour of the flag, and the turn it begins its sway with */
  flag?: MatId;
  phase?: number;
  /** the part that builds the body of the tower, and the part that hangs its lamps and its flag */
  body: PartId;
  lights: PartId;
  name: string;
};

/**
 * a round tower of the prototype: the sills and lamps first (they look at what stands near, so the order of the calls is the prototype's), then the wall with
 * its slits, the footing, the rim and the crown, the floor, and the roof; the flag on the roof's point. y0 is the foot, h the height of the wall, `spire` the roof's height.
 */
export function tower(plan: Plan, cx: number, cz: number, r: number, y0: number, h: number, spire: number, o: TowerOptions): void {
  const put: Put = (m, x, y, z, sx, sy, sz, body) => plan.P(m, x, y, z, sx, sy, sz, body);
  plan.as(o.name);
  const F = Math.floor(r + 0.35) + 0.5;
  plan.into(o.body);
  for (const d of SIDES) {
    const a = d[1] === 0;
    for (let k = 4; k + 1 < h - 2; k += 6) {
      const wx = cx + d[0] * (F + 0.17);
      const wz = cz + d[1] * (F + 0.17);
      const fx = cx + d[0] * (F + 0.5);
      const fz = cz + d[1] * (F + 0.5);
      if (plan.isSolid(fx, y0 + k, fz) || plan.isSolid(fx, y0 + k + 1, fz) || plan.isSolid(fx, y0 + k + 2, fz) || plan.isSolid(fx, y0 + k - 1, fz) || (cz > 10 && Math.abs(fx) < 3)) continue;
      put("trim", wx, y0 + k - 0.25, wz, a ? 0.34 : 1.1, 0.25, a ? 1.1 : 0.34, false);
      put("pink", wx, y0 + k, wz, a ? 0.24 : 0.8, 0.2, a ? 0.8 : 0.24, false);
      put("gold", cx + d[0] * (F + 0.07), y0 + k + 2, cz + d[1] * (F + 0.07), a ? 0.14 : 1.1, 0.18, a ? 1.1 : 0.14, false);
    }
  }
  plan.into(o.lights);
  const q = (r + 1.2) * TOP_OF;
  [[q, q], [-q, q], [q, -q], [-q, -q]].forEach((d, i) => {
    if (plan.isSolid(cx + d[0], y0 + h - 1, cz + d[1]) || plan.isSolid(cx + d[0] * 1.3, y0 + h - 1, cz + d[1] * 1.3)) return;
    put("dark", cx + d[0], y0 + h - 0.35, cz + d[1], 0.08, 0.35, 0.08, false);
    put(GLOWS[i % 3], cx + d[0], y0 + h - 0.9, cz + d[1], 0.46, 0.55, 0.46, false);
    put("dark", cx + d[0], y0 + h - 0.98, cz + d[1], 0.56, 0.08, 0.56, false);
  });
  if (o.noflag) put("glowPink", cx, y0 + h + 2 + spire + 1, cz, 0.5, 0.5, 0.5, false);
  plan.into(o.body);
  ring(put, "wall", cx, cz, r, y0, y0 + h, (x, y, z) => {
    const k = y - y0;
    if ((x === 0 || z === 0) && k > 3 && k < h - 2 && (k - 4) % 6 < 2) return "glass";
    if (k % 6 === 3 && k > 3) return "trim";
    return null;
  });
  ring(put, "base", cx, cz, r + 0.6, y0, y0 + 1);
  ring(put, "trim", cx, cz, r + 1, y0 + h, y0 + h + 1);
  ring(put, "wall", cx, cz, r + 1, y0 + h + 1, y0 + h + 2, (x, _y, z) => (Math.round(Math.atan2(z, x) * r * 1.2) % 2 ? "trim" : null));
  disc(put, "pave", cx, cz, r, y0 + h);
  cone(put, o.roof, cx, cz, r + 0.4, y0 + h + 2, spire);
  if (!o.noflag) plan.into(o.lights).flag([cx, y0 + h + 2 + spire + 1.9, cz], o.flag ?? "red", o.phase ?? 0);
}
