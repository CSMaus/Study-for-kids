import * as THREE from "three";
import { ch, type Rgb } from "../kit/color";

/**
 * what is seen out of a window is made of flat shields and low blocks at their real depths, all in one geometry with a colour for each corner by day and another by night, so the whole view
 * is one thing to draw and the night comes by mixing the two (in the shader of the view, surround.ts: the day colours are `color`, the night ones `NIGHT_COLOUR`). nothing here is lit: the faces are
 * shaded as the numbers say, the top lightest, so a block reads as a block.
 *
 * a face that no one in the room can ever see is not made: the bottom of a block that stands no higher than the room's floor (the camera of the walk is never under the floor, and the galleries'
 * look from above), and the face of a block that is turned away from the room and lies beyond the wall farther than the nearest thing may be (`Away`): to see it one would have to stand
 * outside, past the block.
 */

const BYTE = 255;
/** how much of its colour each face of a block keeps: the top, the long sides, the short sides, the bottom */
const SHADE = { top: 1, long: 0.82, short: 0.7, bottom: 0.55 } as const;
/** the height of the room's floor: the bottom of a block no higher than it is never seen */
const FLOOR = 0;

/** the name of the attribute of the night colours */
export const NIGHT_COLOUR = "nightColor";

export type Tinted = { geometry: THREE.BufferGeometry };

/** the side of the room the view lies on: the axis (0 for x, 2 for z), the way out (+1 or -1), and how far out a face that looks out must lie to be one no one in the room sees */
export type Away = { axis: 0 | 2; sign: 1 | -1; beyond: number };

type Corners = readonly (readonly [number, number, number])[];
type Cube = { x: number; y: number; z: number; s: number; day: number; night: number };

/** the sides a face of a block lies on, as places in the list of its neighbours */
const SOUTH = 0;
const NORTH = 1;
const EAST = 2;
const WEST = 3;
const UP = 4;
const DOWN = 5;
const NO_NEIGHBOURS: readonly boolean[] = [false, false, false, false, false, false];
/** the places of cubes are told apart to a thousandth of a block (two cubes side by side differ by their size, made by the same sums) */
const PLACE_GRAIN = 1000;
const cubeKey = (x: number, y: number, z: number, s: number): string => `${Math.round(x * PLACE_GRAIN)}|${Math.round(y * PLACE_GRAIN)}|${Math.round(z * PLACE_GRAIN)}|${Math.round(s * PLACE_GRAIN)}`;

export class Mesher {
  private readonly at: number[] = [];
  private readonly by: number[] = [];
  private readonly nt: number[] = [];
  private readonly index: number[] = [];
  /** the cubes kept until the geometry is made, by their place and size */
  private readonly cubes = new Map<string, Cube>();

  constructor(private readonly away: Away | null = null) {}

  /** a quad from four corners, with a colour by day and by night at each corner */
  quad(corners: Corners, day: readonly Rgb[], night: readonly Rgb[]): void {
    const n = this.at.length / 3;
    corners.forEach((c, i) => {
      this.at.push(c[0], c[1], c[2]);
      this.by.push(day[i][0] / BYTE, day[i][1] / BYTE, day[i][2] / BYTE);
      this.nt.push(night[i][0] / BYTE, night[i][1] / BYTE, night[i][2] / BYTE);
    });
    this.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }

  /** a flat shield of one colour by day and by night, standing across the view (a face of a layer): the corners go round, a quad is seen from both sides */
  shield(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, day: number, night: number): void {
    const corners = [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]] as const;
    this.quad(corners, Array(4).fill(ch(day)), Array(4).fill(ch(night)));
  }

  /** a shield whose colour goes from one end to the other, as the sky does from the horizon to its top (bottom to top) */
  band(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, lowDay: number, highDay: number, lowNight: number, highNight: number): void {
    const corners = [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]] as const;
    this.quad(corners, [ch(lowDay), ch(lowDay), ch(highDay), ch(highDay)], [ch(lowNight), ch(lowNight), ch(highNight), ch(highNight)]);
  }

  /** whether the face of a block that looks along `axis` to `sign` and lies at `at` is turned away from the room, beyond where anyone in it may stand */
  private hidden(axis: 0 | 2, sign: 1 | -1, at: number): boolean {
    const a = this.away;
    return a !== null && a.axis === axis && a.sign === sign && sign * at > a.beyond;
  }

  /**
   * a block, by the middle of its foot and its size, one colour by day and by night; the faces no one in the room sees are left out. a cube (a block of a tree, of a house of the village) is
   * kept until the geometry is made: a face of it that lies against a cube of the same size is inside the two and is not made (`build`)
   */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, day: number, night: number): void {
    if (sx === sy && sy === sz) {
      this.cubes.set(cubeKey(x, y, z, sx), { x, y, z, s: sx, day, night });
      return;
    }
    this.faces(x, y, z, sx, sy, sz, day, night, NO_NEIGHBOURS);
  }

  /** the faces of a block, those against a neighbour (by the side it lies on: +z, -z, +x, -x, up, down) left out */
  private faces(x: number, y: number, z: number, sx: number, sy: number, sz: number, day: number, night: number, against: readonly boolean[]): void {
    const [x0, x1, y0, y1, z0, z1] = [x - sx / 2, x + sx / 2, y, y + sy, z - sz / 2, z + sz / 2];
    const face = (corners: Corners, shade: number) => this.quad(corners, Array(4).fill(scaled(ch(day), shade)), Array(4).fill(scaled(ch(night), shade)));
    if (!against[UP]) face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], SHADE.top);
    if (!against[SOUTH] && !this.hidden(2, 1, z1)) face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], SHADE.long);
    if (!against[NORTH] && !this.hidden(2, -1, z0)) face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], SHADE.long);
    if (!against[EAST] && !this.hidden(0, 1, x1)) face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], SHADE.short);
    if (!against[WEST] && !this.hidden(0, -1, x0)) face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], SHADE.short);
    if (!against[DOWN] && y0 > FLOOR) face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], SHADE.bottom);
  }

  /** the faces of the cubes kept, each without those that lie against another cube of its size */
  private flush(): void {
    for (const c of this.cubes.values()) {
      const s = c.s;
      const against = [
        this.cubes.has(cubeKey(c.x, c.y, c.z + s, s)),
        this.cubes.has(cubeKey(c.x, c.y, c.z - s, s)),
        this.cubes.has(cubeKey(c.x + s, c.y, c.z, s)),
        this.cubes.has(cubeKey(c.x - s, c.y, c.z, s)),
        this.cubes.has(cubeKey(c.x, c.y + s, c.z, s)),
        this.cubes.has(cubeKey(c.x, c.y - s, c.z, s)),
      ];
      this.faces(c.x, c.y, c.z, s, s, s, c.day, c.night, against);
    }
    this.cubes.clear();
  }

  /** how many faces are made (the cubes kept are made first) */
  get count(): number {
    this.flush();
    return this.index.length / 6;
  }

  /** the geometry: the day colours are `color`, the night ones `NIGHT_COLOUR`; the view mixes the two by the night */
  build(): Tinted {
    this.flush();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.at, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.by, 3));
    geometry.setAttribute(NIGHT_COLOUR, new THREE.Float32BufferAttribute(this.nt, 3));
    geometry.setIndex(this.index);
    return { geometry };
  }
}

const scaled = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

/** the colour of each corner at a depth of the night, as the view's shader mixes it: a part of the way from its day colour to its night one (for the checks) */
export function tintAt(geometry: THREE.BufferGeometry, night: number): Float32Array {
  const day = geometry.getAttribute("color").array as Float32Array;
  const dark = geometry.getAttribute(NIGHT_COLOUR).array as Float32Array;
  const out = new Float32Array(day.length);
  for (let i = 0; i < day.length; i++) out[i] = day[i] + (dark[i] - day[i]) * night;
  return out;
}
