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

/** a cone of H layers, hollow */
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
}

/** the gold spike and the gold ball on the point of a cone, whose point is at y */
function spike(plan: Plan, x: number, y: number, z: number): void {
  plan.trim({ kind: "finial", at: [x, y, z], high: 2.3, wide: 0.8, mat: "gold" }, () => {
    plan.P("gold", x, y, z, 0.4, 1.6, 0.4);
    plan.P("gold", x, y + 1.6, z, 0.7, 0.7, 0.7);
  });
}

/** a little lamp that is one block in the old look and a round one in the new */
export function bulb(plan: Plan, mat: MatId, at: readonly [number, number, number], size: readonly [number, number, number]): void {
  plan.trim({ kind: "bulb", at: [at[0], at[1], at[2]], high: size[1], wide: Math.max(...size), mat }, () => plan.P(mat, at[0], at[1], at[2], size[0], size[1], size[2], false));
}

/** how high and how wide the models of the new look may be that stand instead of a tree with a trunk of h logs, of a bush and of a flower (castle.ts); under a roof of glass a tree is no wider than its blocks */
export const treeSize = (h: number, wide = 4.6) => ({ high: h + 3.3, wide });
export const TREE_BLOCKS = 3;
export const BUSH_SIZE = { high: 1.5, wide: 2 } as const;
export const BLOOM_SIZE = { high: 0.6, wide: 0.6 } as const;
/** the little gardens: a bush of the round hedge, a bunch of flowers in the bed, a lamp, and the fountain as wide as the ring of its stones */
export const HEDGE_SIZE = { high: 1.25, wide: 1.4 } as const;
export const BUNCH_SIZE = { high: 0.85, wide: 1.1 } as const;
export const LAMP_SIZE = { high: 2.2, wide: 0.6 } as const;
/** the two tall lamps before the vestibule */
export const LAMP_POST = { high: 3.1, wide: 0.9 } as const;
/** a pot plant of the greenhouse */
export const POT_SIZE = { high: 1, wide: 0.95 } as const;
export const FOUNTAIN_SIZE = { high: 3.1, wide: 5.2 } as const;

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

/** a bush is no solid: the hero walks through it, in the court as in the village (the owner's word of 23.12.2026) */
const BUSH_BODY = false;

/**
 * the layers of a clipped round bush from the ground up: the side of the layer and its height. each layer is a cross of three boxes that lie beside one another (a middle one the whole
 * side long, and a narrower one at each side of it), so the bush is round from above and no box of it is in another (the owner's word of 27.12.2026: a thing in a thing flickers)
 */
const BUSH_LAYERS: readonly (readonly [number, number])[] = [
  [1.0, 0.25],
  [1.4, 0.35],
  [1.6, 0.4],
  [1.3, 0.3],
  [0.8, 0.2],
];
const BUSH_WING = 0.2;
/** the blossoms of a bush: where each sits on its side (x, the layer it is on, z, as parts of the layer's half side), and its size */
const BUSH_BLOSSOMS: readonly (readonly [number, number, number])[] = [[1, 1, 0.3], [-1, 2, -0.4], [0.4, 2, 1], [-0.3, 1, -1], [1, 3, -0.5], [-1, 3, 0.5], [0.2, 4, 1], [-0.5, 2, 1]];
const BLOSSOM = 0.2;

/** a clipped round bush with blossoms on its sides, walked through (the owner, 26.12.2026: the bushes of four lumps were like old sponges of moss) */
export function bush(put: Put, x: number, y: number, z: number, leaf: MatId, flower: MatId): void {
  let foot = y;
  const feet: number[] = [];
  for (const [side, high] of BUSH_LAYERS) {
    const narrow = side - BUSH_WING * 2;
    put(leaf, x, foot, z, narrow, high, side, BUSH_BODY);
    for (const way of [-1, 1]) put(leaf, x + way * (narrow / 2 + BUSH_WING / 2), foot, z, BUSH_WING, high, narrow, BUSH_BODY);
    feet.push(foot);
    foot += high;
  }
  // a blossom stands on the face of its layer, out of the leaves, and in none of them
  for (const [bx, layer, bz] of BUSH_BLOSSOMS) {
    const [side, high] = BUSH_LAYERS[layer];
    const out = side / 2 + BLOSSOM / 2;
    const onX = Math.abs(bx) === 1;
    const narrow = side / 2 - BUSH_WING;
    put(flower, x + (onX ? bx * out : bx * narrow), feet[layer] + (high - BLOSSOM) / 2, z + (onX ? bz * (narrow - BLOSSOM / 2) : bz * out), BLOSSOM, BLOSSOM, BLOSSOM, BUSH_BODY);
  }
}

/** a flower: a thin stem and a head. the walk takes it for no solid (walk/world.ts, `castleSolids`): the hero walks through a flower as through grass */
export function bloom(put: Put, x: number, y: number, z: number, head: MatId): void {
  put("stem", x, y, z, 0.1, 0.4, 0.1);
  put(head, x, y + 0.4, z, 0.34, 0.3, 0.34);
}

export const SIDES: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const TOP_OF = 0.7071;
/** how far past its radius the ring of a tower reaches (the measure of `ring`) */
export const RING_OUT = 0.35;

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
  const windows: { way: readonly [number, number]; y: number }[] = [];
  // (the round stone of the new look covers the ends of the walls that meet the tower: they are cut at its cells. a small tower meets houses at its cells one and a half off its middle)
  plan.towers.push({ part: o.body, name: o.name, x: cx, z: cz, radius: Math.hypot(F, r < 2 ? 1.5 : 1), y0, high: h, windows, roof: { mat: o.roof, spire } });
  for (const d of SIDES) {
    const a = d[1] === 0;
    for (let k = 4; k + 1 < h - 2; k += 6) {
      const wx = cx + d[0] * (F + 0.17);
      const wz = cz + d[1] * (F + 0.17);
      const fx = cx + d[0] * (F + 0.5);
      const fz = cz + d[1] * (F + 0.5);
      if (plan.isSolid(fx, y0 + k, fz) || plan.isSolid(fx, y0 + k + 1, fz) || plan.isSolid(fx, y0 + k + 2, fz) || plan.isSolid(fx, y0 + k - 1, fz) || (cz > 10 && Math.abs(fx) < 3)) continue;
      windows.push({ way: d, y: y0 + k });
      put("trim", wx, y0 + k - 0.25, wz, a ? 0.34 : 1.1, 0.25, a ? 1.1 : 0.34, false);
      put("pink", wx, y0 + k, wz, a ? 0.24 : 0.8, 0.2, a ? 0.8 : 0.24, false);
      put("gold", cx + d[0] * (F + 0.07), y0 + k + 2, cz + d[1] * (F + 0.07), a ? 0.14 : 1.1, 0.18, a ? 1.1 : 0.14, false);
    }
  }
  plan.into(o.lights);
  const q = (r + 1.2) * TOP_OF;
  [[q, q], [-q, q], [q, -q], [-q, -q]].forEach((d, i) => {
    if (plan.isSolid(cx + d[0], y0 + h - 1, cz + d[1]) || plan.isSolid(cx + d[0] * 1.3, y0 + h - 1, cz + d[1] * 1.3)) return;
    plan.trim({ kind: "lantern", at: [cx + d[0], y0 + h - 1.02, cz + d[1]], high: 1.02, wide: 0.66, mat: GLOWS[i % 3] }, () => {
      put("dark", cx + d[0], y0 + h - 0.35, cz + d[1], 0.08, 0.35, 0.08, false);
      put(GLOWS[i % 3], cx + d[0], y0 + h - 0.9, cz + d[1], 0.46, 0.55, 0.46, false);
      put("dark", cx + d[0], y0 + h - 0.98, cz + d[1], 0.56, 0.08, 0.56, false);
    });
  });
  if (o.noflag) bulb(plan, "glowPink", [cx, y0 + h + 2 + spire + 1, cz], [0.5, 0.5, 0.5]);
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
  spike(plan, cx, y0 + h + 2 + spire, cz);
  if (!o.noflag) plan.into(o.lights).flag([cx, y0 + h + 2 + spire + 1.9, cz], o.flag ?? "red", o.phase ?? 0);
  // what is built after the tower is cut by its wall and by what is inside it: a house that stands against it ends at its stone
  plan.round(cx, cz, r + RING_OUT, y0, y0 + h);
}
