import * as THREE from "three";
import { SUN_FROM } from "./light";
import { ANCHOR } from "./pieces";

/**
 * the masonry of the castle of the new look, made of shape and not of a picture: a wall is laid of bricks that each have a bevel and a tone of their own, a round tower of rings of the
 * same bricks on two courses of grey stones, with a collar under its roof and a cone of scales, and its windows have a round top, a frame of stones and a pink sill (the sample:
 * .local/look/village.ts, `castleWall`, `tower`, `archWindow`). everything goes into one shape with colours on its corners, so all the masonry is one call to the screen; the panes are
 * a second shape, as they shine by night.
 */

type V = readonly [number, number, number];
type Tones = readonly THREE.Color[];

const tone = (hex: number): THREE.Color => new THREE.Color(hex);
const toned = (hex: number, to: number, share: number): THREE.Color => tone(hex).lerp(tone(to), share);
const WHITE = 0xffffff;
const NIGHT_BLUE = 0x1c2350;
/** the light bricks of the walls, the grey stones of the foot, the stones of a belt */
export const BRICKS: Tones = [tone(0xf6f0e4), tone(0xefe6d6), tone(0xe5dac8), tone(0xf9f5ec)];
export const STONES: Tones = [tone(0xb4bbcb), tone(0xc9cfdc), tone(0x9ba4b8)];
export const BELT: Tones = [tone(0xd9cfc0), tone(0xe4dbcd), tone(0xcfc5b8)];
const JOINT = tone(0xa9a3b0);
const SILL = tone(0xff8fb0);
const GOLD = tone(0xffcf4a);
export const roofTones = (hex: number): Tones => [tone(hex), toned(hex, WHITE, 0.28), tone(hex), toned(hex, NIGHT_BLUE, 0.22)];

/** how deep the joint between two bricks is, and how much of a brick its bevel takes */
const DEEP = 0.06;
const BEVEL = 0.045;
export const COURSE = 0.5;
/** the joints from afar are one plane that looks the way the bricks do, so it takes as much light as they: it is made as dark as the bevels, which look aside and down, come out in the light */
const FAR_JOINT = { share: 0.5, dark: 0.68, shade: 1 } as const;
/** (a wall that looks away from the sun has no lit bevels: its joints are as they are, and grow darker the more it turns to the sun) */
const farJoint = (tone0: THREE.Color, nx: number, nz: number): THREE.Color => {
  const sunny = Math.min(1, Math.max(0, (2 * (nx * SUN_FROM[0] + nz * SUN_FROM[2])) / Math.hypot(SUN_FROM[0], SUN_FROM[2])));
  return FAR_TONE.copy(tone0).lerp(JOINT, FAR_JOINT.share).multiplyScalar(FAR_JOINT.shade + (FAR_JOINT.dark - FAR_JOINT.shade) * sunny);
};
const FAR_TONE = new THREE.Color();

const hash = (a: number, b: number, c = 0): number => {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return s - Math.floor(s);
};
const pick = (tones: Tones, a: number, b: number, c = 0): THREE.Color => tones[Math.floor(hash(a, b, c) * tones.length)];

type Seen = "always" | "near" | "far";

/** four-cornered faces with a colour, laid one after another into one shape */
export class Faces {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly colour: number[] = [];
  /** from where each face is seen: from near and afar, from near alone (the bevels of a brick), from afar alone (the plane of the joints behind the bricks) */
  private readonly seen: Seen[] = [];
  /** the point by which each face goes to a piece of the masonry (pieces.ts): faces that close one another's gaps go together, or the wall has a slit where a near piece meets a far one */
  private readonly anchor: number[] = [];
  private held: V | null = null;
  /** what is laid in `lay` goes to one piece, the one `at` is in */
  together(at: V, lay: () => void): void {
    const outer = this.held;
    this.held = outer ?? at;
    lay();
    this.held = outer;
  }
  get count(): number {
    return this.position.length / 12;
  }
  /** a face by its corners, against the clock as it is seen */
  quad(a: V, b: V, c: V, d: V, colour: THREE.Color, seen: Seen = "always"): void {
    this.seen.push(seen);
    const [ux, uy, uz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const [vx, vy, vz] = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const long = Math.hypot(nx, ny, nz) || 1;
    const own = this.held ?? [0, 1, 2].map((k) => (a[k] + b[k] + c[k] + d[k]) / 4);
    for (const p of [a, b, c, d]) {
      this.anchor.push(own[0], own[1], own[2]);
      this.position.push(p[0], p[1], p[2]);
      this.normal.push(nx / long, ny / long, nz / long);
      this.colour.push(colour.r, colour.g, colour.b);
    }
  }
  /** a brick on a face: `at(u, v, out)` gives the point; the sides named in `bevel` (left, right, foot, top) go down into the joint, the others end in the plane of the face */
  brick(at: (u: number, v: number, out: number) => V, u0: number, u1: number, v0: number, v1: number, colour: THREE.Color, bevel: readonly [boolean, boolean, boolean, boolean] = [true, true, true, true]): void {
    this.together(at((u0 + u1) / 2, (v0 + v1) / 2, 0), () => this.bevelled(at, u0, u1, v0, v1, colour, bevel));
  }
  private bevelled(at: (u: number, v: number, out: number) => V, u0: number, u1: number, v0: number, v1: number, colour: THREE.Color, [l, r, f, t]: readonly [boolean, boolean, boolean, boolean]): void {
    const [iu0, iu1, iv0, iv1] = [l ? u0 + BEVEL : u0, r ? u1 - BEVEL : u1, f ? v0 + BEVEL : v0, t ? v1 - BEVEL : v1];
    const [a, b, c, d] = [at(iu0, iv0, 0), at(iu1, iv0, 0), at(iu1, iv1, 0), at(iu0, iv1, 0)];
    this.quad(a, b, c, d, colour);
    // (the corner of a joint lies deep only where both its sides do, or where the joint runs on past the brick)
    const [A, B, C, D] = [at(u0, v0, -DEEP), at(u1, v0, -DEEP), at(u1, v1, -DEEP), at(u0, v1, -DEEP)];
    const side = MIXED.copy(colour).lerp(JOINT, 0.45);
    if (f) this.quad(l ? A : at(u0, v0, -DEEP), r ? B : at(u1, v0, -DEEP), b, a, side, "near");
    if (t) this.quad(d, c, r ? C : at(u1, v1, -DEEP), l ? D : at(u0, v1, -DEEP), side, "near");
    if (l) this.quad(f ? A : at(u0, v0, -DEEP), a, d, t ? D : at(u0, v1, -DEEP), side, "near");
    if (r) this.quad(b, f ? B : at(u1, v0, -DEEP), t ? C : at(u1, v1, -DEEP), c, side, "near");
  }
  /** a box whose middle is `at(x, y, z)`; `turn` turns it in the plane of the wall */
  box(at: (x: number, y: number, z: number) => V, x: number, y: number, z: number, sx: number, sy: number, sz: number, colour: THREE.Color, turn = 0): void {
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const p = (i: number, j: number, k: number): V => at(x + (i * sx * cos - j * sy * sin) / 2, y + (i * sx * sin + j * sy * cos) / 2, z + (k * sz) / 2);
    this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), colour);
    this.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), colour);
    this.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), colour);
    this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), colour);
    this.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), colour);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.colour, 3));
    // (the picture of a pane is one colour: every corner reads its middle)
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((this.position.length / 3) * 2).fill(0.5), 2));
    g.userData[ANCHOR] = Float32Array.from(this.anchor);
    g.setIndex(this.corners("far"));
    g.computeBoundingSphere();
    return g;
  }
  /** the list of the triangles of the same shape as it is drawn from afar: a brick is its face alone, before one plane that is the joints */
  farIndex(): THREE.BufferAttribute {
    return this.corners("near");
  }
  /** the triangles of every face but those seen only from the place that is named */
  private corners(but: Seen): THREE.BufferAttribute {
    const index: number[] = [];
    this.seen.forEach((from, q) => from !== but && index.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3));
    return new THREE.BufferAttribute(new Uint32Array(index), 1);
  }
}
const MIXED = new THREE.Color();

/**
 * the bricks of one upright face of a whole block of a wall: two courses, a whole brick and under it two halves that go on in the blocks beside. `middle` is the middle of the block, `n`
 * the way the face looks; `beside` says whether the block to the left, to the right, under and over has the same face laid of bricks (there the joint is cut, elsewhere the brick ends flat)
 */
export function blockFace(faces: Faces, middle: V, n: V, tones: Tones, beside: readonly [boolean, boolean, boolean, boolean]): void {
  const u: V = [n[2], 0, -n[0]];
  const at = (x: number, y: number, out: number): V => [middle[0] + u[0] * x + n[0] * (0.5 + out), middle[1] + y, middle[2] + u[2] * x + n[2] * (0.5 + out)];
  const along = middle[0] * u[0] + middle[2] * u[2];
  const plane = middle[0] * n[0] + middle[2] * n[2] + n[0] * 91 + n[2] * 57;
  const [left, right, under, over] = beside;
  faces.together(middle, () => {
    faces.brick(at, -0.5, 0.5, -0.5, 0, pick(tones, along, middle[1], plane), [left, right, under, true]);
    faces.brick(at, -0.5, 0, 0, 0.5, pick(tones, along - 0.5, middle[1] + COURSE, plane), [false, true, true, over]);
    faces.brick(at, 0, 0.5, 0, 0.5, pick(tones, along + 0.5, middle[1] + COURSE, plane), [true, false, true, over]);
    faces.quad(at(-0.5, -0.5, -DEEP), at(0.5, -0.5, -DEEP), at(0.5, 0.5, -DEEP), at(-0.5, 0.5, -DEEP), farJoint(tones[0], n[0], n[2]), "far");
  });
}

/** a long bar of a wall (a belt, a cornice, a kerb) as a row of stones laid close, each with a tone of its own: the picture of one block drawn over the whole of it was a smear with dark spots */
export function layBar(faces: Faces, middle: V, size: V, tones: Tones): void {
  const long = size[0] >= size[2] ? 0 : 2;
  const many = Math.max(1, Math.round(size[long]));
  const rows = Math.max(1, Math.round(size[1] / COURSE));
  const at = (x: number, y: number, z: number): V => [middle[0] + x * size[0], middle[1] + y * size[1], middle[2] + z * size[2]];
  // (a face by its middle, its way across and its way up, in halves of the bar; across × up looks out)
  const face = (n: V, u: V, v: V, across: number, up: number): void => {
    for (let i = 0; i < across; i++)
      for (let j = 0; j < up; j++) {
        const p = (a: number, b: number): V => {
          const [s, t] = [(a / across) - 0.5, (b / up) - 0.5];
          return at(n[0] / 2 + u[0] * s + v[0] * t, n[1] / 2 + u[1] * s + v[1] * t, n[2] / 2 + u[2] * s + v[2] * t);
        };
        const mid = p(i + 0.5, j + 0.5);
        faces.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), pick(tones, Math.floor(mid[long]), n[1] === 0 ? j : 7, middle[1] + middle[2 - long]));
      }
  };
  const [x, z] = long === 0 ? [many, 1] : [1, many];
  face([0, 0, 1], [1, 0, 0], [0, 1, 0], x, rows);
  face([0, 0, -1], [-1, 0, 0], [0, 1, 0], x, rows);
  face([1, 0, 0], [0, 0, -1], [0, 1, 0], z, rows);
  face([-1, 0, 0], [0, 0, 1], [0, 1, 0], z, rows);
  face([0, 1, 0], [1, 0, 0], [0, 0, -1], x, z);
  face([0, -1, 0], [1, 0, 0], [0, 0, 1], x, z);
}

/** a round tower: its middle, how far its stone reaches, its foot and the height of its wall, its windows (the way each looks, and its foot above the ground), and its roof (none: something else stands on it) */
export type RoundTower = {
  x: number;
  z: number;
  radius: number;
  y0: number;
  high: number;
  windows: readonly { way: readonly [number, number]; y: number }[];
  /** `share`: how much of the roof stands yet, from its eave up, while it grows (left out: the whole) */
  roof: { colour: number; spire: number; share?: number } | null;
};

/** the height of the pieces the masonry is cut into (pieces.ts, `tall`) */
export const STOREY = 6;
const TURN = Math.PI * 2;
const BRICK_LONG = 0.95;
const STONE_COURSES = 2;
const COLLAR = { high: 0.5, out: [0.16, 0.34] } as const;
/** how far past the wall the roof reaches (the lamps of a tower hang under its edge), and how far a row of scales is from the next along the slope */
const EAVE = 1.35;
const ROW = 0.56;
const SCALE_WIDE = 0.74;
const LIFT = 0.1;

/** one ring of bricks about the middle of a tower */
export function layCourse(faces: Faces, t: { x: number; z: number }, radius: number, y: number, high: number, long: number, tones: Tones, row: number): void {
  const round = TURN * radius;
  const n = Math.round(round / long);
  const one = round / n;
  const at = (u: number, v: number, out: number): V => [t.x + Math.sin(u / radius) * (radius + out), v, t.z + Math.cos(u / radius) * (radius + out)];
  for (let i = 0; i < n; i++) {
    const from = (i + (row % 2) * 0.5) * one;
    faces.brick(at, from, from + one, y, y + high, pick(tones, i + row * 3.7, row, t.x));
  }
}

export function layTower(faces: Faces, panes: Faces, t: RoundTower): void {
  const course = (radius: number, y: number, high: number, long: number, tones: Tones, row: number): void => layCourse(faces, t, radius, y, high, long, tones, row);
  const rows = Math.round(t.high / COURSE);
  for (let row = 0; row < rows; row++) course(row < STONE_COURSES ? t.radius + 0.05 : t.radius, t.y0 + row * COURSE, COURSE, BRICK_LONG, row < STONE_COURSES ? STONES : BRICKS, row);
  // the heart of the tower: the flat bricks of one course do not meet those of the next on a round wall, and behind the slits between them is this wall and not the sky
  const heart = t.radius - DEEP * 2;
  const sides = Math.round((TURN * heart) / BRICK_LONG);
  const within = (i: number, y: number, r: number = heart): V => [t.x + Math.sin((i / sides) * TURN) * r, y, t.z + Math.cos((i / sides) * TURN) * r];
  // (from afar the same wall is the joints between the bricks. it is laid in storeys, so each piece of the tower that is near or far has its own part of it)
  const joints = (i: number): THREE.Color => farJoint(BRICKS[0], Math.sin(((i + 0.5) / sides) * TURN), Math.cos(((i + 0.5) / sides) * TURN));
  for (let low = t.y0; low < t.y0 + t.high - 1e-6; ) {
    const over = Math.min(t.y0 + t.high, (Math.floor(low / STOREY + 1e-6) + 1) * STOREY);
    for (let i = 0; i < sides; i++) for (const [colour, seen] of [[JOINT, "near"], [joints(i), "far"]] as const) faces.quad(within(i, low), within(i + 1, low), within(i + 1, over), within(i, over), colour, seen);
    low = over;
  }
  // the top of the two courses of stones, which stand out a little
  ledge(faces, t, t.radius, t.radius + 0.05, t.y0 + STONE_COURSES * COURSE, 1);
  const top = t.y0 + t.high;
  if (t.roof) {
    // the collar: two courses of stones that step out under the roof
    COLLAR.out.forEach((out, k) => {
      const y = top - COLLAR.high * (COLLAR.out.length - k);
      course(t.radius + out, y, COLLAR.high, BRICK_LONG * 0.8, k ? STONES : BELT, 40 + k);
      ledge(faces, t, t.radius + (k ? COLLAR.out[k - 1] : 0) - DEEP, t.radius + out, y, -1);
    });
    layRoof(faces, t, top, t.roof);
  } else layTop(faces, t, top);
  for (const w of t.windows) layWindow(faces, panes, t, w);
}

/**
 * the open top of a tower with no roof of its own, as the masons leave it: the thickness of the wall seen from above, its inner side, and a floor of boards a little under the edge. the wall
 * is drawn from outside only, so with nothing here one looked from above through the empty tower. what is built on it later (the platform of the dragon) covers it
 */
const TOP = { thick: 0.75, deep: 0.9, board: 0.62, under: 0.06 } as const;
const BOARDS = [new THREE.Color(0xb98552), new THREE.Color(0xa87546), new THREE.Color(0xc4925f)] as const;
function layTop(faces: Faces, t: RoundTower, top: number): void {
  const inner = t.radius - TOP.thick;
  const floor = top - TOP.deep;
  ledge(faces, t, inner, t.radius, top, 1);
  const n = Math.round((TURN * t.radius) / BRICK_LONG);
  const p = (i: number, y: number): V => [t.x + Math.sin((i / n) * TURN) * inner, y, t.z + Math.cos((i / n) * TURN) * inner];
  for (let i = 0; i < n; i++) faces.quad(p(i + 1, floor), p(i, floor), p(i, top), p(i + 1, top), STONES[i % 2]);
  // the boards lie side by side across the round of the wall, over a dark floor that closes the gaps at their ends
  ledge(faces, t, 0, inner, floor - TOP.under, 1, JOINT);
  const count = Math.ceil((inner * 2) / TOP.board);
  for (let k = 0; k < count; k++) {
    const [x0, x1] = [-inner + k * TOP.board, Math.min(inner, -inner + (k + 1) * TOP.board) - TOP.under];
    const half = Math.sqrt(Math.max(0, inner * inner - Math.min(Math.abs(x0), Math.abs(x1)) ** 2));
    faces.quad([t.x + x0, floor, t.z + half], [t.x + x1, floor, t.z + half], [t.x + x1, floor, t.z - half], [t.x + x0, floor, t.z - half], BOARDS[k % BOARDS.length]);
  }
}

/**
 * how deep in the bricks the plain wall that throws their shadow lies. the sun draws the side that looks away from it, so in the plane of the bricks it left the bevels, which are deeper,
 * before it: thin lines of sun lay on a wall in the shade
 */
const SHADE_DEEP = DEEP * 2;
/** the upright faces of a plain wall, moved into the bricks by that much */
export function sunkShade(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position, normal } = g.attributes;
  for (let i = 0; i < position.count; i++) position.setXYZ(i, position.getX(i) - normal.getX(i) * SHADE_DEEP, position.getY(i), position.getZ(i) - normal.getZ(i) * SHADE_DEEP);
  return g;
}

/** a round tower as the sun sees it: a plain cylinder and the cone of its roof, for the map of shadows, where no brick is seen */
export function towerShade(t: RoundTower): THREE.BufferGeometry[] {
  const sides = 24;
  const wall = new THREE.CylinderGeometry(t.radius - SHADE_DEEP, t.radius - SHADE_DEEP, t.high, sides).translate(t.x, t.y0 + t.high / 2, t.z);
  if (!t.roof) return [wall];
  const tall = t.roof.spire + 2;
  return [wall, new THREE.ConeGeometry(t.radius + EAVE, tall, sides).translate(t.x, t.y0 + t.high + tall / 2, t.z)];
}

/** a flat ring that looks up (1) or down (-1) */
export function ledge(faces: Faces, t: { x: number; z: number }, r0: number, r1: number, y: number, way: 1 | -1, colour: THREE.Color = STONES[0]): void {
  const n = Math.round((TURN * r1) / BRICK_LONG);
  const p = (r: number, i: number): V => [t.x + Math.sin((i / n) * TURN) * r, y, t.z + Math.cos((i / n) * TURN) * r];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [p(r1, i), p(r1, i + 1), p(r0, i + 1), p(r0, i)];
    if (way > 0) faces.quad(a, b, c, d, colour);
    else faces.quad(d, c, b, a, JOINT);
  }
}

/** the round lower edge of a scale: across (parts of its half width) and up (parts of a row), from its left corner to its right one */
const TONGUE: readonly (readonly [number, number])[] = [[-1, 0.42], [-0.72, 0.12], [0, -0.06], [0.72, 0.12], [1, 0.42]];

function layRoof(faces: Faces, t: RoundTower, foot: number, roof: { colour: number; spire: number; share?: number }): void {
  const share = roof.share ?? 1;
  const eave = t.radius + EAVE;
  const tall = roof.spire + 2;
  const slope = Math.hypot(eave, tall);
  const tones = roofTones(roof.colour);
  const dark = toned(roof.colour, NIGHT_BLUE, 0.4);
  /** a point of the cone: the turn, how far up the slope, how far over it */
  const on = (a: number, s: number, over: number): V => {
    const r = eave * (1 - s / slope) + (over * tall) / slope;
    return [t.x + Math.sin(a) * r, foot + (s / slope) * tall + (over * eave) / slope, t.z + Math.cos(a) * r];
  };
  // the heart of the cone under the scales, and its underside
  const sides = 28;
  const tip: V = [t.x, foot + tall, t.z];
  const mid: V = [t.x, foot, t.z];
  for (let i = 0; i < sides; i++) {
    const [a, b] = [(i / sides) * TURN, ((i + 1) / sides) * TURN];
    if (share < 1) faces.quad(on(a, 0, 0), on(b, 0, 0), on(b, slope * share, 0), on(a, slope * share, 0), dark);
    else faces.quad(on(a, 0, 0), on(b, 0, 0), tip, tip, dark);
    if (share < 1) faces.quad(on(a, slope * share, 0), on(b, slope * share, 0), [t.x, foot + tall * share, t.z], on(a, slope * share, 0), dark);
    faces.quad(mid, on(b, 0, 0), on(a, 0, 0), mid, dark);
  }
  const edge = new THREE.Color();
  for (let row = 0, s = 0; s < slope * share - 0.5; row++, s += ROW) {
    const radius = eave * (1 - s / slope);
    const n = Math.max(6, Math.round((TURN * radius) / SCALE_WIDE));
    const half = (Math.PI / n) * 1.02;
    const up = Math.min(slope - 0.02, s + ROW * 1.35);
    for (let i = 0; i < n; i++) {
      const a = ((i + (row % 2) * 0.5) / n) * TURN;
      const colour = pick(tones, i, row, t.x);
      edge.copy(colour).lerp(dark, 0.55);
      const low = TONGUE.map(([x, y]) => on(a + x * half, s + y * ROW, LIFT + (1 - Math.abs(x)) * 0.03));
      const under = TONGUE.map(([x, y]) => on(a + x * half, s + y * ROW, 0));
      // (toward the tip the cone narrows, so a scale does as well)
      const narrow = (half * (slope - up)) / (slope - s);
      const [tl, tr, tm] = [on(a - Math.min(half, narrow * 1.4), up, 0.015), on(a + Math.min(half, narrow * 1.4), up, 0.015), on(a, up, 0.025)];
      faces.quad(low[0], low[1], low[2], tl, colour);
      faces.quad(tl, low[2], tm, tl, colour);
      faces.quad(low[2], low[3], low[4], tr, colour);
      faces.quad(tm, low[2], tr, tm, colour);
      for (let k = 0; k + 1 < TONGUE.length; k++) faces.quad(under[k], under[k + 1], low[k + 1], low[k], edge, "near");
      // (from afar the dark edge under a scale is two faces and not four)
      for (const k of [0, 2]) faces.quad(under[k], under[k + 2], low[k + 2], low[k], edge, "far");
    }
  }
}

const WINDOW = { half: 0.42, high: 1.5, out: 0.07, stones: 7 } as const;
/** a window with a round top on the wall of a tower: a pane, bars, a frame of stones and a pink sill with gold under it */
function layWindow(faces: Faces, panes: Faces, t: RoundTower, w: { way: readonly [number, number]; y: number }): void {
  const [nx, nz] = w.way;
  const at = (x: number, y: number, out: number): V => [t.x + nz * x + nx * (t.radius + out), w.y + y, t.z - nx * x + nz * (t.radius + out)];
  const { half, high, out, stones } = WINDOW;
  panes.quad(at(-half, 0, out), at(half, 0, out), at(half, high, out), at(-half, high, out), PANE_WHITE);
  const arch = (k: number, r: number): V => at(Math.cos((k / stones) * Math.PI) * r, high + Math.sin((k / stones) * Math.PI) * r, out);
  for (let k = 0; k < stones; k++) {
    panes.quad(at(0, high, out), arch(k, half), arch(k + 1, half), at(0, high, out), PANE_WHITE);
    const a = ((k + 0.5) / stones) * Math.PI;
    const key = k === (stones - 1) / 2;
    faces.box(at, Math.cos(a) * (half + 0.13), high + Math.sin(a) * (half + 0.13), out, 0.235, 0.26, key ? 0.34 : 0.26, key ? GOLD : STONES[k % 2], a - Math.PI / 2);
  }
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) faces.box(at, s * (half + 0.13), (high / 3) * (k + 0.5), out, k % 2 ? 0.26 : 0.32, high / 3 - 0.03, 0.26, STONES[(k + (s > 0 ? 1 : 0)) % 2]);
  faces.box(at, 0, high * 0.55 + 0.1, out + 0.03, 0.07, high + 0.5, 0.05, STONES[1]);
  faces.box(at, 0, high * 0.62, out + 0.025, half * 2, 0.07, 0.05, STONES[1]);
  faces.box(at, 0, -0.1, out + 0.08, 1.4, 0.18, 0.44, SILL);
}
const PANE_WHITE = tone(WHITE);

/** the arch of wedge stones over the doorway of a wall that looks to the south (+z), a gold one in its middle: the middle of its line at the top, half its width, how far it rises, and the face it lies on */
export function layArch(faces: Faces, top: V, half: number, rise: number): void {
  const radius = (half * half + rise * rise) / (2 * rise);
  const reach = Math.asin(half / radius);
  const at = (x: number, y: number, z: number): V => [top[0] + x, top[1] - radius + y, top[2] + z];
  const n = 9;
  for (let k = 0; k < n; k++) {
    const a = reach * (((k + 0.5) / n) * 2 - 1);
    const key = k === (n - 1) / 2;
    faces.box(at, Math.sin(a) * radius, Math.cos(a) * radius, key ? 0.16 : 0.13, (2 * reach * radius) / n - 0.03, 0.5, key ? 0.32 : 0.26, key ? GOLD : STONES[k % 2], -a);
  }
}

const IVY: Tones = [tone(0x4aa84f), tone(0x63bf5b), tone(0x378a45), tone(0x7ccf66)];
const IVY_LEAVES = 16;
/** a tuft of ivy on a wall that looks to the south: small pointed leaves that hang one over another, within the plate `size` whose middle is `middle` */
export function layIvy(faces: Faces, middle: V, size: V): void {
  for (let k = 0; k < IVY_LEAVES; k++) {
    const h = (salt: number): number => hash(middle[0] * 3.1 + k, middle[1] * 1.7 + salt, k);
    const [x, y] = [(h(1) - 0.5) * (size[0] + 0.15), ((k + h(2)) / IVY_LEAVES - 0.5) * size[1]];
    const [w, l, turn] = [0.13 + h(3) * 0.05, 0.17 + h(4) * 0.07, (h(5) - 0.5) * 1.6];
    // (each leaf lies on its own depth, so no two are in one plane)
    const out = size[2] / 2 - 0.1 + (k / IVY_LEAVES) * 0.1;
    const p = (i: number, j: number, z: number): V => [middle[0] + x + i * w * Math.cos(turn) - j * l * Math.sin(turn), middle[1] + y + i * w * Math.sin(turn) + j * l * Math.cos(turn), middle[2] + out + z];
    faces.quad(p(0, -1, 0.07), p(1, 0.25, 0), p(0, 0.7, 0.03), p(-1, 0.25, 0), pick(IVY, k, middle[0], middle[1]));
  }
}

/** the boxes a round tower is for the walk: strips across it, each as deep as the circle is there, so the body is as round as the picture */
const STRIP = 0.5;
export function towerStrips(t: { x: number; z: number; radius: number }): { x: number; z: number; sx: number; sz: number }[] {
  const n = Math.ceil((t.radius * 2) / STRIP);
  const wide = (t.radius * 2) / n;
  return Array.from({ length: n }, (_, i) => {
    const x = -t.radius + (i + 0.5) * wide;
    return { x: t.x + x, z: t.z, sx: wide, sz: 2 * Math.sqrt(t.radius ** 2 - x ** 2) };
  });
}
