import type { Vec3, PartId } from "./data";

/**
 * the record of the castle seen from outside: what its builders place, with nothing drawn, so the same record gives the scene, the solids and faces the
 * tests read, and the sheets. a piece is a box (the prototype's `P`): the middle of its foot at (x, y, z), its size, the material it is made of, the part of the
 * castle that builds it (a stage or an annex) and the thing it belongs to. a thing that is not a box is a flag, a light, or a scattering, recorded on its own.
 */

/** the materials of the castle; each is one batch of the scene (one drawing call) */
export const MATERIALS = [
  "wall", "base", "trim", "pave", "roofBlue", "roofTeal", "wood", "plank", "log", "leaf", "leafPink", "hedge", "glass", "pane", "door",
  "butter", "terracotta", "purple", "straw", "gold", "red", "pink", "white", "dark", "stem", "navy", "lawn", "water", "glow", "glowPink", "glowBlue",
] as const;
export type MatId = (typeof MATERIALS)[number];

export type Piece = {
  part: PartId;
  /** the thing the piece belongs to: pieces of one thing may enter one another, pieces of two things may not (kit/faces.ts) */
  name: string;
  mat: MatId;
  at: Vec3;
  size: Vec3;
  /** a solid: the walker and the tests meet it. what is only a covering (a plank of ivy, a lamp) is not a solid, and says so */
  body: boolean;
};

export type FlagPiece = { part: PartId; at: Vec3; color: MatId; phase: number };
export type LightPiece = { part: PartId; at: Vec3; color: number; reach: number; weight: number };
export type SmokePiece = { part: PartId; at: Vec3; size: number };

/**
 * a round tower as a whole, for the new look, which draws it round (src/look/masonry.ts): the thing and the part its blocks belong to, how far its stone reaches, its foot, the height of
 * its wall, the windows (the way each looks and its foot), and its roof (none: its top is built of its own blocks)
 */
export type TowerPiece = {
  part: PartId;
  name: string;
  x: number;
  z: number;
  radius: number;
  y0: number;
  high: number;
  windows: { way: readonly [number, number]; y: number }[];
  roof: { mat: MatId; spire: number } | null;
};

/**
 * a tree, a bush or a flower (and what stands among them in the little gardens: a bunch of flowers, a lamp, a fountain) as a whole, for the new look, which stands a model there (castle.ts): the part it belongs to, the middle of its foot, how high and how wide it may be,
 * whether it is of the pink kind, and the pieces it is built of in the old look
 */
export type GreenPiece = { part: PartId; kind: "tree" | "bush" | "bloom" | "bunch" | "lamp" | "fountain"; at: Vec3; high: number; wide: number; pink: boolean; pieces: readonly Piece[] };

/**
 * a thing the new look makes round (src/look/castleTrim.ts) and the old one of blocks: what it is, the middle of its foot (of a shield, its middle on the wall), how high and how wide it
 * is, the material that gives its colour or its light, the way it looks from its wall, and the pieces it is built of in the old look. a wire goes from `at` to `to` and has no pieces
 */
export type TrimPiece = {
  part: PartId;
  kind: "dome" | "finial" | "lantern" | "bulb" | "wire" | "gallery" | "balcony" | "telescope" | "shield" | "banner" | "gable" | "glassroof" | "glasswall" | "door" | "window";
  at: Vec3;
  high: number;
  wide: number;
  mat: MatId;
  way?: readonly [number, number];
  to?: Vec3;
  /** a dome that is open toward the north, for a telescope */
  slit?: boolean;
  /** a gable roof: where it ends to the north and to the south (its ridge runs along x over the middle of `at`) */
  ends?: readonly [number, number];
  /** how thick a door is, and how far a glass roof reaches from its middle to its sides */
  deep?: number;
  pieces: readonly Piece[];
};
type TrimSpec = Omit<TrimPiece, "part" | "pieces">;

const TOWER_STONE: readonly MatId[] = ["wall", "base", "trim", "pave", "glass", "pink"];
/** whether a block is one of those the round tower of the new look stands instead of: its wall, its rim, its floor, its slits with their sills, and its roof (its lamps and the gold on its point stay) */
export const ofTower = (t: TowerPiece, p: Piece): boolean =>
  p.part === t.part && p.name === t.name && p.at[1] >= t.y0 - 1 / 2 && (t.roof !== null || p.at[1] < t.y0 + t.high) && (TOWER_STONE.includes(p.mat) || p.mat === t.roof?.mat || (p.mat === "gold" && p.at[1] < t.y0 + t.high));

const KEY_STEP = 50;
const QUARTER = 0.25;
const QUARTERS = 4;
/** less than this is no width: two edges nearer than this are one */
const SLIVER = 1e-6;
const HALF = 0.5;

/** a round tower as the things about it meet it: its middle, how far from the middle its cells reach, and the heights it stands between */
export type Round = { x: number; z: number; reach: number; y0: number; y1: number };

/** the edges of the strips of a span from a to b: its two ends and every half of a block between them */
function halves(a: number, b: number): number[] {
  const out = [a];
  for (let v = Math.floor(a / HALF + 1 + SLIVER) * HALF; v < b - SLIVER; v += HALF) if (v > a + SLIVER) out.push(v);
  out.push(b);
  return out;
}

/** the builder: `into` says which part the next pieces belong to, `as` which thing; `P` places a box as the prototype's `P` does (a box of the same place and size twice is placed once) */
export class Plan {
  readonly pieces: Piece[] = [];
  readonly flags: FlagPiece[] = [];
  readonly lights: LightPiece[] = [];
  readonly smoke: SmokePiece[] = [];
  readonly towers: TowerPiece[] = [];
  readonly greens: GreenPiece[] = [];
  readonly trims: TrimPiece[] = [];
  /** the places a bush, a flower or a tree is not put at (the prototype's `taken`): x, z, radius, and what stands there */
  readonly taken: { x: number; z: number; radius: number; kind: string }[] = [];
  private part: PartId = "moat";
  private thing = "castle";
  private readonly seen = new Set<string>();
  private readonly solid = new Set<string>();
  private readonly rounds: Round[] = [];

  into(part: PartId): this {
    this.part = part;
    return this;
  }

  as(name: string): this {
    this.thing = name;
    return this;
  }

  /** a box with the middle of its foot at (x, y, z) (the prototype's P) */
  P(mat: MatId, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, body = true): void {
    const unit = sx === 1 && sy === 1 && sz === 1;
    if (unit && x % 1 === 0 && y % 1 === 0 && z % 1 === 0) this.solid.add(`${x},${y},${z}`);
    // a thing that is built after a round tower is placed only where it is outside the tower: what is in its stone is not seen, and a thing in a thing flickers
    if (this.strips(this.rounds, mat, x, y, z, sx, sy, sz, body)) return;
    // a whole block set half a block off the others (a round tower's ring against a wall) that lies partly inside blocks that stand already is placed only where it is outside them:
    // what is inside has no face that is seen, and its faces would lie in the planes of theirs
    if (unit && y % 1 === 0 && !(x % 1 === 0 && z % 1 === 0)) {
      const parts = this.outside(x, y, z);
      if (parts) {
        for (const q of parts) this.place(mat, q[0], y, q[1], q[2], 1, q[3], body);
        return;
      }
    }
    this.place(mat, x, y, z, sx, sy, sz, body);
  }

  private place(mat: MatId, x: number, y: number, z: number, sx: number, sy: number, sz: number, body: boolean): void {
    const key = [x, y, z, sx, sy, sz].map((v) => Math.round(v * KEY_STEP)).join(",");
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.pieces.push({ part: this.part, name: this.thing, mat, at: [x, y, z], size: [sx, sy, sz], body });
  }

  /** the parts of a whole block at (x, y, z) that are outside whole blocks placed already: each quarter of its foot is in one or not; the quarters that are not make boxes (x, z, width, depth) */
  private outside(x: number, y: number, z: number): (readonly [number, number, number, number])[] | null {
    const out: (readonly [number, number, number, number])[] = [];
    let covered = 0;
    for (const dz of [-QUARTER, QUARTER]) {
      const free = [-QUARTER, QUARTER].filter((dx) => !this.solid.has(`${Math.round(x + dx)},${Math.round(y)},${Math.round(z + dz)}`));
      covered += QUARTERS / 2 - free.length;
      if (free.length === 2) out.push([x, z + dz, 1, QUARTER * 2]);
      else for (const dx of free) out.push([x + dx, z + dz, QUARTER * 2, QUARTER * 2]);
    }
    return covered === 0 ? null : out;
  }

  /**
   * a round tower stands here from y0 to y1: its ring and what is inside it, as the cells of its blocks that are not farther than `reach` from its middle. the builder of the tower says so
   * when the tower is built, and every box placed after it is cut by it (`clear`)
   */
  round(x: number, z: number, reach: number, y0: number, y1: number): void {
    this.rounds.push({ x, z, reach, y0, y1 });
  }

  /**
   * a box of a thing that is built before the towers that will stand in its place (the cap of a tooth of a wall where a tower rises through the wall): it is cut by them
   * as if they stood already, so the towers do not stand in it when they are built
   */
  cutBy(towers: readonly Round[], mat: MatId, x: number, y: number, z: number, sx: number, sy: number, sz: number, body: boolean): void {
    if (!this.strips(towers, mat, x, y, z, sx, sy, sz, body)) this.place(mat, x, y, z, sx, sy, sz, body);
  }

  /** places the parts of a box that are outside these round towers and says so; places nothing and says no when none of them touches the box */
  private strips(rounds: readonly Round[], mat: MatId, x: number, y: number, z: number, sx: number, sy: number, sz: number, body: boolean): boolean {
    const parts = Plan.clear(rounds, x, y, z, sx, sy, sz);
    if (!parts) return false;
    for (const q of parts) this.place(mat, (q[0] + q[1]) / 2, y, (q[2] + q[3]) / 2, q[1] - q[0], sy, q[3] - q[2], body);
    return true;
  }

  /** whether the point is in a cell of one of these round towers */
  private static inRound(rounds: readonly Round[], x: number, z: number): boolean {
    return rounds.some((r) => Math.hypot(Math.round(x - r.x), Math.round(z - r.z)) <= r.reach);
  }

  /**
   * the parts of a box that are outside these round towers, as boxes (x0, x1, z0, z1), or null when no tower touches it. the box is looked at in strips half a block wide
   * (the cells of a tower and the blocks of a wall both end on a half), and the strips that are alike are joined again
   */
  private static clear(rounds: readonly Round[], x: number, y: number, z: number, sx: number, sy: number, sz: number): (readonly [number, number, number, number])[] | null {
    const near = rounds.filter((r) => y < r.y1 - SLIVER && y + sy > r.y0 + SLIVER && Math.abs(x - r.x) < r.reach + 1 + sx / 2 && Math.abs(z - r.z) < r.reach + 1 + sz / 2);
    if (near.length === 0) return null;
    const xs = halves(x - sx / 2, x + sx / 2);
    const zs = halves(z - sz / 2, z + sz / 2);
    const out: [number, number, number, number][] = [];
    let cut = false;
    for (let i = 0; i + 1 < xs.length; i++) {
      const runs: [number, number][] = [];
      for (let k = 0; k + 1 < zs.length; k++) {
        if (Plan.inRound(near, (xs[i] + xs[i + 1]) / 2, (zs[k] + zs[k + 1]) / 2)) cut = true;
        else if (runs.length > 0 && runs[runs.length - 1][1] === zs[k]) runs[runs.length - 1][1] = zs[k + 1];
        else runs.push([zs[k], zs[k + 1]]);
      }
      for (const run of runs) {
        const wide = out.find((q) => q[1] === xs[i] && q[2] === run[0] && q[3] === run[1]);
        if (wide) wide[1] = xs[i + 1];
        else out.push([xs[i], xs[i + 1], run[0], run[1]]);
      }
    }
    return cut ? out : null;
  }

  /** whether a whole block of the castle was placed at this point (the prototype's isSolid) */
  isSolid(x: number, y: number, z: number): boolean {
    return this.solid.has(`${Math.round(x)},${Math.round(y)},${Math.round(z)}`);
  }

  /** a tree, a bush or a flower with its foot at `at`: `build` places its pieces, and they are remembered as one thing */
  green(kind: GreenPiece["kind"], at: Vec3, size: { high: number; wide: number }, pink: boolean, build: () => void): void {
    const first = this.pieces.length;
    build();
    this.greens.push({ part: this.part, kind, at, ...size, pink, pieces: this.pieces.slice(first) });
  }

  /** a thing the new look makes round: `build` places its blocks, and they are remembered as one thing */
  trim(spec: TrimSpec, build: () => void = () => {}): void {
    const first = this.pieces.length;
    build();
    this.trims.push({ part: this.part, ...spec, pieces: this.pieces.slice(first) });
  }

  flag(at: Vec3, color: MatId, phase: number): void {
    this.flags.push({ part: this.part, at, color, phase });
  }

  light(at: Vec3, color: number, reach: number, weight: number): void {
    this.lights.push({ part: this.part, at, color, reach, weight });
  }

  puff(at: Vec3, size: number): void {
    this.smoke.push({ part: this.part, at, size });
  }

  occupy(x: number, z: number, radius: number, kind = "thing"): void {
    this.taken.push({ x, z, radius, kind });
  }

  /** whether a circle at (x, z) touches a place that is taken (the prototype's occ); `except` leaves out the places of one kind */
  occupied(x: number, z: number, radius: number, except?: string): boolean {
    return this.taken.some((t) => t.kind !== except && Math.hypot(x - t.x, z - t.z) < t.radius + radius);
  }
}

/** a function that places a box: the plan's `P`, or the plan's `P` seen through a mirror and a shift (an annex whose numbers were written for the other side) */
export type Put = (mat: MatId, x: number, y: number, z: number, sx?: number, sy?: number, sz?: number, body?: boolean) => void;

/** a `Put` for an annex whose numbers are written for the other side of the castle: x is mirrored and z shifted, in the data, not in the builder */
export function mirrored(plan: Plan, mirror: 1 | -1, shiftZ: number): Put {
  return (mat, x, y, z, sx, sy, sz, body) => plan.P(mat, x * mirror, y, z + shiftZ, sx, sy, sz, body);
}
