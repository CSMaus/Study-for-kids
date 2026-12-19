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

const KEY_STEP = 50;
const QUARTER = 0.25;
const QUARTERS = 4;

/** the builder: `into` says which part the next pieces belong to, `as` which thing; `P` places a box as the prototype's `P` does (a box of the same place and size twice is placed once) */
export class Plan {
  readonly pieces: Piece[] = [];
  readonly flags: FlagPiece[] = [];
  readonly lights: LightPiece[] = [];
  readonly smoke: SmokePiece[] = [];
  /** the places a bush, a flower or a tree is not put at (the prototype's `taken`): x, z, radius, and what stands there */
  readonly taken: { x: number; z: number; radius: number; kind: string }[] = [];
  private part: PartId = "moat";
  private thing = "castle";
  private readonly seen = new Set<string>();
  private readonly solid = new Set<string>();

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

  /** whether a whole block of the castle was placed at this point (the prototype's isSolid) */
  isSolid(x: number, y: number, z: number): boolean {
    return this.solid.has(`${Math.round(x)},${Math.round(y)},${Math.round(z)}`);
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
