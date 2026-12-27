import * as THREE from "three";
import * as P from "./palette";

/**
 * the blocks of ice, of heat and of a toy's colour, as a stuff of the world (the owner, 26.12.2026: "кубики льда не выглядят таковыми, как и кубики огня, очень некрасиво, надо
 * полностью переделать их дизайн"; "цифра, это часть блока, это либо вдавлина, либо наоборот рельеф выступающий"; "ты можешь делать объём через карты нормали. ты подумал, что
 * будет, если у нас в одном кадре будет 100 блоков? а 200 или 500?"). the task: .local/sandbox/blocks-ice-fire.md.
 *
 * one stuff and one program for all the blocks of a kind, drawn as instances: five hundred floes are one call to the screen. what a block is (its number, the face the number is
 * on, the grain of its own pattern, its state) is told for each instance (BLOCK_ATTRIBUTES). nothing is seen through and nothing is sorted:
 *   - a floe: the face is solid; its depth is an inner layer of white cracks and bubbles moved by the direction of the look (it slides under the face as the camera goes
 *     round), the colour of what is behind it (the ground under a look from above, the sky under a level one) mixed in, a bright edge all round each face, a corner or two
 *     chipped off (each floe its own), glints that flash, a dusting of snow on top; near fire a warm light on it, and it is wet when the heat is close;
 *   - a stone of heat: a dark crust with a net of cracks where lava breathes, each stone its own net; corners broken off; it goes out to grey ash;
 *   - a toy block: its own picture and colour as before.
 * a number is a volume of the block, lit by the sun of the scene, and no picture on it: the heights of the ten figures are one small picture (createBlockDigits: stepped, a grid
 * of 24 to a face). on ice the number stands out as a growth of frost; in a stone of heat it is a crack with the brightest lava on its floor; in a toy block it is cut in, its
 * floor darker. near the camera (a face over NEAR pixels across) the look goes a few steps along the heights, so the walls of a cut open and close as the camera goes round;
 * farther there is only the light on its edge; smaller than a child can read, the numbers of the blocks fade and the number of the cap of the column stays.
 */

/** the steps of the grid of a figure along a face, and the points of the picture a figure takes (the grid and a border round it) */
export const DIGIT_GRID = 24;
const DIGIT_PAD = 4;
const DIGIT_CELL = DIGIT_GRID + 2 * DIGIT_PAD;
/** a figure is drawn in a box 1 wide and 1.6 high, a unit this many steps, with a round stroke this many steps thick */
const UNIT = 9.1;
const STROKE = 4.3;
/** how large the figures of a number of one, two and three figures are, and how far apart their middles stand, in sides of the face */
const SMALLER = [1, 0.78, 0.52] as const;
const PITCH = [0, 0.4, 0.27] as const;
/** how deep a number is cut in and how far it stands out, in sides of its face */
const DEEP = 0.125;
const HIGH = 0.1;
/** a face this many pixels across is near: the look goes along the heights there */
const NEAR = 48;
/** the fires that light the blocks at once */
export const FIRES = 4;

/** how much of the side of its face a number takes, top to bottom */
export const digitShare = (n: number): number => ((1.4 * UNIT + STROKE) / DIGIT_GRID) * SMALLER[Math.min(3, String(Math.abs(Math.round(n))).length) - 1];

type Pen = {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(x: number, y: number, r: number, from: number, to: number): void;
  ellipse(x: number, y: number, rx: number, ry: number, from: number, to: number): void;
  curveTo(x1: number, y1: number, x2: number, y2: number, x: number, y: number): void;
};
const PI = Math.PI;
/** the outlines of the figures, each the way of a round pen (y goes down): large, round and thick, open shapes, so 1 and 7, 6 and 9, 3 and 8 are told apart at a glance */
const FIGURES: readonly ((g: Pen) => void)[] = [
  (g) => g.ellipse(0.5, 0.8, 0.4, 0.7, 0, 2 * PI),
  (g) => {
    g.moveTo(0.3, 0.46);
    g.lineTo(0.62, 0.1);
    g.lineTo(0.62, 1.5);
  },
  (g) => {
    g.arc(0.5, 0.5, 0.4, 1.05 * PI, 2.22 * PI);
    g.lineTo(0.1, 1.5);
    g.lineTo(0.9, 1.5);
  },
  (g) => {
    g.arc(0.47, 0.44, 0.34, 1.15 * PI, 2.5 * PI);
    g.arc(0.47, 1.14, 0.36, 1.5 * PI, 2.85 * PI);
  },
  (g) => {
    g.moveTo(0.72, 1.5);
    g.lineTo(0.72, 0.1);
    g.lineTo(0.1, 1.06);
    g.lineTo(0.92, 1.06);
  },
  (g) => {
    g.moveTo(0.84, 0.1);
    g.lineTo(0.24, 0.1);
    g.lineTo(0.16, 0.74);
    g.arc(0.48, 1.08, 0.4, 1.22 * PI, 2.82 * PI);
  },
  (g) => {
    g.moveTo(0.76, 0.12);
    g.curveTo(0.42, 0.2, 0.1, 0.62, 0.1, 1.1);
    g.arc(0.5, 1.1, 0.4, PI, 3 * PI);
  },
  (g) => {
    g.moveTo(0.1, 0.1);
    g.lineTo(0.9, 0.1);
    g.lineTo(0.42, 1.5);
  },
  (g) => {
    g.arc(0.5, 0.43, 0.33, 0.5 * PI, 2.5 * PI);
    g.arc(0.5, 1.14, 0.38, 1.5 * PI, 3.5 * PI);
  },
  (g) => {
    g.arc(0.5, 0.5, 0.4, 0, 2 * PI);
    g.curveTo(0.9, 0.98, 0.58, 1.4, 0.24, 1.48);
  },
];
/** the middle of the way of each figure across its box: a 1 is narrow and stands to the right of the middle of its box */
const MIDDLE: readonly number[] = FIGURES.map((_, d) => (d === 1 ? 0.46 : d === 4 ? 0.51 : 0.5));

/** the way of the pen of a figure as short straight pieces */
function wayOf(figure: number): number[][] {
  const pieces: number[][] = [];
  let at: [number, number] | null = null;
  const to = (x: number, y: number) => {
    if (at) pieces.push([at[0], at[1], x, y]);
    at = [x, y];
  };
  const pen: Pen = {
    moveTo: (x, y) => {
      at = [x, y];
    },
    lineTo: to,
    arc: (x, y, r, from, until) => pen.ellipse(x, y, r, r, from, until),
    ellipse: (x, y, rx, ry, from, until) => {
      for (let k = 0; k <= 24; k++) {
        const a = from + ((until - from) * k) / 24;
        to(x + rx * Math.cos(a), y + ry * Math.sin(a));
      }
    },
    curveTo: (x1, y1, x2, y2, x, y) => {
      const [x0, y0] = at ?? [x1, y1];
      for (let k = 1; k <= 16; k++) {
        const t = k / 16;
        const u = 1 - t;
        to(u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y);
      }
    },
  };
  FIGURES[figure](pen);
  return pieces;
}

/** the steps of the grid a figure takes (1) and leaves (0), the first row the lowest: a step is of the figure when its middle is within half a stroke of the way of the pen */
export function stepsOf(figure: number): Uint8Array {
  const way = wayOf(figure);
  const bits = new Uint8Array(DIGIT_GRID * DIGIT_GRID);
  const reach = (STROKE / 2 / UNIT) ** 2;
  for (let j = 0; j < DIGIT_GRID; j++) {
    for (let i = 0; i < DIGIT_GRID; i++) {
      const x = MIDDLE[figure] + (i + 0.5 - DIGIT_GRID / 2) / UNIT;
      const y = 0.8 - (j + 0.5 - DIGIT_GRID / 2) / UNIT;
      for (const [ax, ay, bx, by] of way) {
        const long = (bx - ax) ** 2 + (by - ay) ** 2;
        const t = long > 0 ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)) : 0;
        if ((x - ax - t * (bx - ax)) ** 2 + (y - ay - t * (by - ay)) ** 2 <= reach) {
          bits[j * DIGIT_GRID + i] = 1;
          break;
        }
      }
    }
  }
  return bits;
}

/**
 * the picture of the heights of the ten figures, side by side, each on DIGIT_CELL points (the first row the lowest). in a point: red, how high the figure is there (nothing
 * outside it, the most in the middle of a stroke, less on the step at its edge); green and blue, which way the height rises there (the slope, a half is none); alpha, how near
 * the figure is (all in it, falling to nothing four steps away)
 */
export function createBlockDigits(): THREE.DataTexture {
  const wide = DIGIT_CELL * 10;
  const data = new Uint8Array(wide * DIGIT_CELL * 4);
  for (let d = 0; d < 10; d++) {
    const bits = stepsOf(d);
    const on = (i: number, j: number): number => (i >= 0 && j >= 0 && i < DIGIT_GRID && j < DIGIT_GRID ? bits[j * DIGIT_GRID + i] : 0);
    for (let y = 0; y < DIGIT_CELL; y++) {
      for (let x = 0; x < DIGIT_CELL; x++) {
        const i = x - DIGIT_PAD;
        const j = y - DIGIT_PAD;
        const edge = on(i, j) === 1 && on(i - 1, j) + on(i + 1, j) + on(i, j - 1) + on(i, j + 1) < 4;
        // the slope: where the steps of the figure lie, of the eight round this one
        const gx = on(i + 1, j - 1) + 2 * on(i + 1, j) + on(i + 1, j + 1) - on(i - 1, j - 1) - 2 * on(i - 1, j) - on(i - 1, j + 1);
        const gy = on(i - 1, j + 1) + 2 * on(i, j + 1) + on(i + 1, j + 1) - on(i - 1, j - 1) - 2 * on(i, j - 1) - on(i + 1, j - 1);
        let near = on(i, j) === 1 ? 0 : 5;
        for (let v = -4; v <= 4 && near > 0; v++) for (let u = -4; u <= 4; u++) if (on(i + u, j + v) === 1) near = Math.min(near, Math.hypot(u, v));
        const at = (y * wide + d * DIGIT_CELL + x) * 4;
        data[at] = on(i, j) === 1 ? (edge ? 170 : 255) : 0;
        data[at + 1] = Math.round(127.5 + gx * 31);
        data[at + 2] = Math.round(127.5 + gy * 31);
        data[at + 3] = Math.round(255 * Math.max(0, 1 - near / 4.5));
      }
    }
  }
  const t = new THREE.DataTexture(data, wide, DIGIT_CELL, THREE.RGBAFormat);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/** the kinds of block of this stuff */
export type BlockKind = "ice" | "heat" | "toy" | "amber" | "moon" | "stone" | "crate";

/**
 * what is told of each instance of a block, in two attributes of four numbers:
 *   aBlock: its number and one (0: it has none); the face the number is on (0 front, 1 back, 2 right, 3 left, 4 top, 5 bottom) and eight times the quarter turns of the number
 *           on that face; the grain of its own pattern (0 to 1); how far its number has come (0 to 1);
 *   aState: ice, how wet it is; heat, how far it has gone out (0 to 1) | a flash of light on it (a touch, a number that comes) | 1 when the shape is a bar of cells one over
 *           another, and 2 when its number is always shown (the cap of a column) | nothing yet
 */
export const BLOCK_ATTRIBUTES = ["aBlock", "aState"] as const;

/** the face of a box a direction is of, as aBlock tells it, and the quarter turns of a number whose right is `right` on that face */
export function faceCode(normal: THREE.Vector3, right: THREE.Vector3): number {
  const face = normal.z > 0.5 ? 0 : normal.z < -0.5 ? 1 : normal.x > 0.5 ? 2 : normal.x < -0.5 ? 3 : normal.y > 0.5 ? 4 : 5;
  // the right and the up of the picture of a face of a box, as the program has them
  const t = Math.abs(normal.y) > 0.5 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0).cross(normal).normalize();
  const b = normal.clone().cross(t);
  const quarter = (Math.round(Math.atan2(right.dot(b), right.dot(t)) / (Math.PI / 2)) + 4) % 4;
  return face + 8 * quarter;
}

export type Blocks = {
  /** the picture of the heights of the figures */
  digits: THREE.DataTexture;
  /** the stuff of a kind of block; a toy block has its picture and its colour (one stuff for each colour, all one program) */
  /** the stuff of a kind; `sort` is which stone a hewn stone is (0 sandstone, 1 slate, 2 green stone): one program for all the sorts */
  /** `round` is the stuff for the rounded shape (roundedCube): the face of a point is told by the shape, its normal is the soft one */
  material(kind: BlockKind, toy?: { map: THREE.Texture; colour: number }, sort?: number, round?: boolean): THREE.MeshLambertMaterial;
  /** the two attributes of the instances, for a shape of so many instances (BLOCK_ATTRIBUTES) */
  attributes(shape: THREE.BufferGeometry, count: number): { block: THREE.InstancedBufferAttribute; state: THREE.InstancedBufferAttribute };
  /**
   * each frame: the time (it stands with less motion), the night (0 to 1), whether the look goes along the heights (not in the cheap picture), and the fires that light the
   * blocks: where each is and how bright
   */
  update(time: number, night: number, near: boolean, fires: readonly { at: readonly [number, number, number]; bright: number }[]): void;
  dispose(): void;
};

const colourOf = (hex: number): THREE.Color => new THREE.Color(hex);

/**
 * a cube with its edges and its corners rounded, a real shape (its outline has no sharp corner): a gem, or a stone worn by hands. each side is a net of points, close
 * together on the roundings (`steps` to each); every point knows the side it is of (`aFace`, by which the pictures of the sides are laid), and its normal is the soft one.
 * the picture of a side runs as on a plain box, so a number stands the same on both
 */
export function roundedCube(size: number | readonly [number, number, number], radius: number, steps = 3): THREE.BufferGeometry {
  // (a beam of ten or a slab of a hundred is the same shape, longer: its picture then runs from 0 to its length in cells, a whole number at each seam of two cells)
  const halves = typeof size === "number" ? [size / 2, size / 2, size / 2] : [size[0] / 2, size[1] / 2, size[2] / 2];
  const halfOf = (v: THREE.Vector3) => Math.abs(v.x) * halves[0] + Math.abs(v.y) * halves[1] + Math.abs(v.z) * halves[2];
  const lineOf = (half: number): number[] => {
    const inner = half - radius;
    const line: number[] = [];
    for (let k = 0; k <= steps; k++) line.push(-inner - radius * Math.tan(((steps - k) / steps) * (Math.PI / 4)));
    for (let k = 0; k <= steps; k++) line.push(inner + radius * Math.tan((k / steps) * (Math.PI / 4)));
    return line;
  };
  const n = (steps + 1) * 2;
  const positions: number[] = [];
  const normals: number[] = [];
  const faces: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const sides = [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0)];
  const p = new THREE.Vector3();
  const c = new THREE.Vector3();
  sides.forEach((side, s) => {
    const right = Math.abs(side.y) > 0.5 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3().crossVectors(up, side).normalize();
    const top = new THREE.Vector3().crossVectors(side, right);
    const across = lineOf(halfOf(right));
    const along = lineOf(halfOf(top));
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        p.copy(side).multiplyScalar(halfOf(side)).addScaledVector(right, across[i]).addScaledVector(top, along[j]);
        c.set(
          THREE.MathUtils.clamp(p.x, -(halves[0] - radius), halves[0] - radius),
          THREE.MathUtils.clamp(p.y, -(halves[1] - radius), halves[1] - radius),
          THREE.MathUtils.clamp(p.z, -(halves[2] - radius), halves[2] - radius),
        );
        p.sub(c).normalize();
        normals.push(p.x, p.y, p.z);
        c.addScaledVector(p, radius);
        positions.push(c.x, c.y, c.z);
        faces.push(side.x, side.y, side.z);
        uvs.push(c.dot(right) + Math.max(1, Math.round(halfOf(right) * 2)) / 2, c.dot(top) + Math.max(1, Math.round(halfOf(top) * 2)) / 2);
      }
    }
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < n - 1; i++) {
        const a = s * n * n + j * n + i;
        index.push(a, a + 1, a + n + 1, a, a + n + 1, a + n);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute("aFace", new THREE.Float32BufferAttribute(faces, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  return g;
}

export function createBlocks(): Blocks {
  const digits = createBlockDigits();
  const uniforms = {
    uBlockDigits: { value: digits },
    uBlockTime: { value: 0 },
    uBlockNight: { value: 0 },
    uBlockNear: { value: 1 },
    uBlockFires: { value: Array.from({ length: FIRES }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uBlockSky: { value: colourOf(P.SKY_DAY) },
    uBlockGround: { value: colourOf(P.GRASS) },
    uIceClear: { value: colourOf(P.BLOCK_ICE_CLEAR) },
    uIceDeep: { value: colourOf(P.BLOCK_ICE_DEEP) },
    uIceEdge: { value: colourOf(P.BLOCK_ICE_EDGE) },
    uIceShade: { value: colourOf(P.BLOCK_ICE_SHADE) },
    uIceNight: { value: colourOf(P.BLOCK_ICE_NIGHT) },
    uHeatCrust: { value: colourOf(P.BLOCK_HEAT_CRUST) },
    uHeatWorn: { value: colourOf(P.BLOCK_HEAT_WORN) },
    uHeatLava: { value: colourOf(P.BLOCK_HEAT_LAVA) },
    uHeatCore: { value: colourOf(P.BLOCK_HEAT_CORE) },
    uHeatAsh: { value: colourOf(P.BLOCK_HEAT_ASH) },
    uFireLight: { value: colourOf(P.BLOCK_FIRE_LIGHT) },
    uAmber: { value: colourOf(P.BLOCK_AMBER) },
    uAmberDeep: { value: colourOf(P.BLOCK_AMBER_DEEP) },
    uAmberLight: { value: colourOf(P.BLOCK_AMBER_LIGHT) },
    uAmberGlow: { value: colourOf(P.BLOCK_AMBER_GLOW) },
    uMoon: { value: colourOf(P.BLOCK_MOON) },
    uMoonDeep: { value: colourOf(P.BLOCK_MOON_DEEP) },
    uMoonSilver: { value: colourOf(P.BLOCK_MOON_SILVER) },
    uMoonShade: { value: colourOf(P.BLOCK_MOON_SHADE) },
    uMoonNight: { value: colourOf(P.BLOCK_MOON_NIGHT) },
    uMoonInk: { value: colourOf(P.BLOCK_MOON_INK) },
    uGold: { value: colourOf(P.BLOCK_GEM_GOLD) },
    uGoldDeep: { value: colourOf(P.BLOCK_GEM_GOLD_DEEP) },
    uStoneSand: { value: colourOf(P.BLOCK_STONE_SAND) },
    uStoneSlate: { value: colourOf(P.BLOCK_STONE_SLATE) },
    uStoneGreen: { value: colourOf(P.BLOCK_STONE_GREEN) },
    uStoneFlag: { value: colourOf(P.BLOCK_STONE_FLAG) },
    uStoneMortar: { value: colourOf(P.BLOCK_STONE_MORTAR) },
    uStoneMoss: { value: colourOf(P.BLOCK_STONE_MOSS) },
    uCrateWood: { value: colourOf(P.BLOCK_CRATE_WOOD) },
    uCrateDark: { value: colourOf(P.BLOCK_CRATE_DARK) },
    uCrateIron: { value: colourOf(P.BLOCK_CRATE_IRON) },
    uCrateBurn: { value: colourOf(P.BLOCK_CRATE_BURN) },
    uCrateRope: { value: colourOf(P.BLOCK_CRATE_ROPE) },
    uCrateTag: { value: colourOf(P.BLOCK_CRATE_TAG) },
    uCrateScorch: { value: colourOf(P.BLOCK_CRATE_SCORCH) },
  };
  const skyDay = colourOf(P.SKY_DAY);
  const skyNight = colourOf(P.SKY_NIGHT);
  const made: THREE.MeshLambertMaterial[] = [];

  const given = "varying vec2 vBUvRaw;\nvarying vec3 vBN;\nvarying vec3 vBPos;\nvarying vec3 vBT;\nvarying vec3 vBB;\nvarying vec3 vBWorld;\nvarying vec4 vBlock;\nvarying vec4 vState;";
  const vertex = `#include <begin_vertex>
    vBUvRaw = uv;
    // (on a rounded shape the side of a point is told by the shape: its normal is the soft one, which the light and the outline go by)
    #ifdef BLOCK_ROUND
      vec3 bSideN = aFace;
    #else
      vec3 bSideN = objectNormal;
    #endif
    vBN = bSideN;
    vBlock = aBlock;
    vState = aState;
    // a bar is cells one over another: each cell is a block of its own, with its own grain
    float bBar = mod(floor(aState.z + 0.5), 2.0);
    // (a rounded beam or slab is one shape: its cells are found point by point, where it is drawn)
    #ifdef BLOCK_ROUND
      float bCell = 0.0;
    #else
      float bCell = bBar > 0.5 ? floor(position.y) + 0.5 : 0.0;
    #endif
    vBPos = position - vec3(0.0, bCell, 0.0);
    vBlock.z = fract(aBlock.z + bCell * 0.137);
    // the right and the up of the picture of this face, as the camera sees them: the look and the sun are laid on the face by them
    vec3 bt = abs(bSideN.y) > 0.5 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), bSideN));
    vec3 bb = cross(bSideN, bt);
    #ifdef USE_INSTANCING
      mat3 bm = mat3(modelViewMatrix) * mat3(instanceMatrix);
      vBWorld = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
    #else
      mat3 bm = mat3(modelViewMatrix);
      vBWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    #endif
    vBT = bm * bt;
    vBB = bm * bb;`;

  const pars = `#include <map_pars_fragment>
    ${given}
    uniform sampler2D uBlockDigits;
    uniform float uBlockTime;
    uniform float uBlockNight;
    uniform float uBlockNear;
    uniform vec4 uBlockFires[${FIRES}];
    uniform vec3 uBlockSky;
    uniform vec3 uBlockGround;
    uniform vec3 uIceClear;
    uniform vec3 uIceDeep;
    uniform vec3 uIceEdge;
    uniform vec3 uIceShade;
    uniform vec3 uIceNight;
    uniform vec3 uHeatCrust;
    uniform vec3 uHeatWorn;
    uniform vec3 uHeatLava;
    uniform vec3 uHeatCore;
    uniform vec3 uHeatAsh;
    uniform vec3 uFireLight;
    uniform vec3 uAmber;
    uniform vec3 uAmberDeep;
    uniform vec3 uAmberLight;
    uniform vec3 uAmberGlow;
    uniform vec3 uMoon;
    uniform vec3 uMoonDeep;
    uniform vec3 uMoonSilver;
    uniform vec3 uMoonShade;
    uniform vec3 uMoonNight;
    uniform vec3 uMoonInk;
    uniform vec3 uGold;
    uniform vec3 uGoldDeep;
    uniform vec3 uStoneSand;
    uniform vec3 uStoneSlate;
    uniform vec3 uStoneGreen;
    uniform vec3 uStoneFlag;
    uniform vec3 uStoneMortar;
    uniform vec3 uStoneMoss;
    uniform vec3 uCrateWood;
    uniform vec3 uCrateDark;
    uniform vec3 uCrateIron;
    uniform vec3 uCrateBurn;
    uniform vec3 uCrateRope;
    uniform vec3 uCrateTag;
    uniform vec3 uCrateScorch;
    uniform float uBlockSort;
    vec3 bEmit;
    vec2 vBUv;
    float bHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    // a soft noise of whole steps: the cracks of a stone of heat are its level lines
    float bNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = p - i;
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(bHash(i), bHash(i + vec2(1.0, 0.0)), f.x), mix(bHash(i + vec2(0.0, 1.0)), bHash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    // the number at a point of its face (0 to 1 each way, the number upright): how high, which way the height rises (two numbers round a half), how near the figure is
    vec4 bFigure(float number, vec2 p) {
      float n = number - 1.0;
      float count = n < 9.5 ? 1.0 : n < 99.5 ? 2.0 : 3.0;
      float size = count < 1.5 ? ${SMALLER[0].toFixed(2)} : count < 2.5 ? ${SMALLER[1].toFixed(2)} : ${SMALLER[2].toFixed(2)};
      float pitch = count < 1.5 ? 0.0 : count < 2.5 ? ${PITCH[1].toFixed(2)} : ${PITCH[2].toFixed(2)};
      vec3 figures = count < 1.5 ? vec3(n, 0.0, 0.0) : count < 2.5 ? vec3(floor(n / 10.0), mod(n, 10.0), 0.0) : vec3(floor(n / 100.0), floor(mod(n, 100.0) / 10.0), mod(n, 10.0));
      vec4 best = vec4(0.0, 0.5, 0.5, 0.0);
      float room = ${(DIGIT_PAD / DIGIT_GRID).toFixed(4)};
      for (int k = 0; k < 3; k++) {
        if (float(k) >= count) break;
        vec2 q = (p - vec2(0.5 + (float(k) - (count - 1.0) * 0.5) * pitch, 0.5)) / size + 0.5;
        if (q.x <= -room || q.x >= 1.0 + room || q.y <= -room || q.y >= 1.0 + room) continue;
        float d = k == 0 ? figures.x : k == 1 ? figures.y : figures.z;
        vec2 t = (floor(q * ${DIGIT_GRID}.0 + ${DIGIT_PAD}.0) + 0.5) / ${DIGIT_CELL}.0;
        vec4 s = texture2D(uBlockDigits, vec2((floor(d + 0.5) + t.x) / 10.0, t.y));
        if (s.a > best.a) best = s;
      }
      return best;
    }`;

  /** the part all the kinds share: the face, the look and the sun laid on it, the number of the block on this face */
  const begin = `
    vec3 bN = normalize(vBN);
    float bFace = bN.z > 0.5 ? 0.0 : bN.z < -0.5 ? 1.0 : bN.x > 0.5 ? 2.0 : bN.x < -0.5 ? 3.0 : bN.y > 0.5 ? 4.0 : 5.0;
    vec3 bTv = normalize(vBT);
    vec3 bBv = normalize(vBB);
    vec3 bNv = normalize(cross(bTv, bBv));
    vec3 bLook = normalize(vViewPosition);
    vec3 bLookT = vec3(dot(bLook, bTv), dot(bLook, bBv), dot(bLook, bNv));
    vec2 bOff = bLookT.xy / max(bLookT.z, 0.35);
    bOff *= min(1.0, 1.3 / max(0.001, length(bOff)));
    vec3 bSun = normalize(vec3(-0.4, 0.8, 0.45));
    #if NUM_DIR_LIGHTS > 0
      bSun = vec3(dot(directionalLights[0].direction, bTv), dot(directionalLights[0].direction, bBv), dot(directionalLights[0].direction, bNv));
    #endif
    // a rounded beam of ten or a slab of a hundred is one shape, and its picture runs over all its cells: each cell is a block of its own, with its own grain
    #ifdef BLOCK_ROUND
      vec2 bWhole = mod(floor(vState.z + 0.5), 2.0) > 0.5 ? floor(vBUvRaw * 0.9999) : vec2(0.0);
    #else
      vec2 bWhole = vec2(0.0);
    #endif
    vBUv = vBUvRaw - bWhole;
    float bSeed = fract(vBlock.z + (bWhole.y + bWhole.x * 3.7) * 0.137);
    vec2 bTexel = floor(vBUv * 16.0);
    float bEdge = min(min(bTexel.x, 15.0 - bTexel.x), min(bTexel.y, 15.0 - bTexel.y));
    // how many pixels across this face is on the screen
    float bPixels = 1.0 / max(1e-5, max(length(dFdx(vBUvRaw)), length(dFdy(vBUvRaw))));
    float bNear = step(${NEAR}.0, bPixels) * uBlockNear;
    // the number: on its face, turned upright, coming from its middle; the numbers of the blocks fade where they are too small to read, the number of a cap stays
    float bNumber = floor(vBlock.x + 0.5);
    float bCode = floor(vBlock.y + 0.5);
    float bFlags = floor(vState.z + 0.5);
    float bTurn = floor(bCode / 8.0) * 1.5707963;
    mat2 bRound = mat2(cos(bTurn), -sin(bTurn), sin(bTurn), cos(bTurn));
    vec2 bP = bRound * (vBUv - 0.5) + 0.5;
    vec2 bOffP = bRound * bOff;
    vec2 bSunP = bRound * bSun.xy;
    float bCome = vBlock.w;
    float bHas = step(0.5, bNumber) * step(abs(mod(bCode, 8.0) - bFace), 0.5) * step(0.001, bCome);
    bHas *= max(step(1.5, mod(bFlags, 4.0)), smoothstep(7.0, 11.0, bPixels * 0.6));
    float bOpen = bCome * 0.9;
    bEmit = vec3(0.0);
    // the corners broken off: one or two of the eight, each block its own, in steps
    vec3 bStep = (floor(vBPos * 16.0) + 0.5) / 16.0;
    vec3 bCorner = sign(vec3(bHash(vec2(bSeed, 1.0)) - 0.5, bHash(vec2(bSeed, 2.0)) - 0.5, bHash(vec2(bSeed, 3.0)) - 0.5));
    vec3 bOther = sign(vec3(bHash(vec2(bSeed, 4.0)) - 0.5, bHash(vec2(bSeed, 5.0)) - 0.5, bHash(vec2(bSeed, 6.0)) - 0.5));
    float bChip = max(dot(bStep, bCorner) - (1.41 - CHIP * (0.5 + bHash(vec2(bSeed, 7.0)))), dot(bStep, bOther) - (1.41 - CHIP * bHash(vec2(bSeed, 8.0))));
    // no point of a block is ever left out (the owner, 26.12.2026: the corners "просто исчезают"): the outline of a block is always its whole cube, and a chip is a facet of
    // another shade on a corner that stands free (not under another block, not inside a bar)
    bChip = step(0.0, bChip) * (1.0 - step(0.5, vState.w)) * (1.0 - mod(bFlags, 2.0));
    // the thin dark seam at the very rim of a face: two blocks side by side are two blocks, and a corner is seen against the grass and the sky
    vec2 bRim = min(vBUv, 1.0 - vBUv);
    float bSeam = step(min(bRim.x, bRim.y), 0.022);
  `;

  /** a number cut into the face: whether this point is in the cut, how deep the look comes to rest in it (0 the face, 1 the floor), on a wall or not, and where on the floor */
  const cut = `
    vec4 bAt = bHas > 0.5 ? bFigure(bNumber, bP) : vec4(0.0, 0.5, 0.5, 0.0);
    float bIn = step(0.5, bAt.r) * step(length(bP - 0.5), bOpen);
    float bDeep = 0.0;
    float bWall = 0.0;
    vec2 bSlope = bAt.gb - 0.5;
    vec2 bFloor = bP;
    if (bIn > 0.5) {
      bDeep = 1.0;
      if (bNear > 0.5) {
        // the look goes down into the cut: where it leaves the figure before the floor, it has come to a wall
        for (int k = 1; k <= 3; k++) {
          vec4 s = bFigure(bNumber, bP - bOffP * (${DEEP.toFixed(3)} * bCome * float(k) / 3.0));
          if (s.r < 0.5) {
            bDeep = (float(k) - 0.5) / 3.0;
            bWall = 1.0;
            bSlope = s.gb - 0.5;
            break;
          }
        }
        bFloor = bP - bOffP * ${DEEP.toFixed(3)} * bCome;
      } else if (bAt.r < 0.8) {
        // far: the step at the edge of the figure is its wall
        bDeep = 0.5;
        bWall = 1.0;
      }
    }
    // a wall is lit when it faces the sun (the lower wall of a cut, under a sun from above), and the floor under the wall toward the sun lies in its shade
    float bLit = dot(normalize(bSlope + vec2(0.0001)), normalize(bSunP + vec2(0.0001)));
    float bShade = bIn * (1.0 - bWall) * (1.0 - step(0.5, bFigure(bNumber, bFloor + normalize(bSunP + vec2(0.0001)) * 0.07).r));
    // the edge of the face at the cut, away from the sun, catches the light
    float bLip = (1.0 - bIn) * step(0.6, bAt.a) * step(0.2, -bLit) * bHas;
  `;

  /**
   * a gem of the dragon's treasure and those beside it (sun amber, moonstone): toward which gems it stands (told in aState.w, over the bit of "joined": 2 left, 4 right, 8 under,
   * 16 over), so the rim toward one is a thin solder of gold and no edge; and whether it has grown with nine others into one ingot (aState.x: 1, or 2 to 5 for the four cells of
   * the ingot's gold cap, low left, low right, high left, high right), whose seams are gone and whose own number is not shown: the cap bears the ten
   */
  const gem = `
    float gX = floor(vState.x + 0.5);
    float gFused = step(0.5, gX);
    float gCap = max(0.0, gX - 1.0);
    float gMask = floor(vState.w * 0.5 + 0.01);
    float gL = mod(gMask, 2.0);
    float gR = mod(floor(gMask / 2.0), 2.0);
    float gD = mod(floor(gMask / 4.0), 2.0);
    float gU = mod(floor(gMask / 8.0), 2.0);
    float gA = bFace < 0.5 ? gL : bFace < 1.5 ? gR : bFace > 3.5 && bFace < 4.5 ? gL : 0.0;
    float gB = bFace < 0.5 ? gR : bFace < 1.5 ? gL : bFace > 3.5 && bFace < 4.5 ? gR : 0.0;
    float gC = bFace < 3.5 ? gD : 0.0;
    float gE = bFace < 3.5 ? gU : 0.0;
    float gJoin = max(max(gA * step(vBUv.x, 0.07), gB * step(0.93, vBUv.x)), max(gC * step(vBUv.y, 0.07), gE * step(0.93, vBUv.y)));
    float gOuter = min(min(gA > 0.5 ? 9.0 : bTexel.x, gB > 0.5 ? 9.0 : 15.0 - bTexel.x), min(gC > 0.5 ? 9.0 : bTexel.y, gE > 0.5 ? 9.0 : 15.0 - bTexel.y));
    // the facets of a cut stone: the rims toward the light (the upper and the left) are bright, the others dark
    float gHigh = min(1.0, step(14.5, bTexel.y) * (1.0 - gE) + step(bTexel.x, 0.5) * (1.0 - gA));
    float gLow = min(1.0, step(bTexel.y, 0.5) * (1.0 - gC) + step(14.5, bTexel.x) * (1.0 - gB));
    float gGrain = bHash(bTexel + bSeed * 43.0 + bFace * 7.0);
    if (gFused > 0.5) bHas = 0.0;
    vec3 bWorldLook = normalize(cameraPosition - vBWorld);
    vec3 bBehind = mix(uBlockSky, uBlockGround, clamp(bWorldLook.y * 1.6 + 0.25, 0.0, 1.0));
  `;
  /** the rims of a gem and the gold of an ingot's cap, with its ten cut dark into the gold over the four cells of the cap (after the gem's own colour is found) */
  const gemEnd = `
    if (gJoin > 0.5) {
      if (gFused < 0.5) { bCol = mix(uGold, uGoldDeep, 0.5 * gGrain); bShine = 0.22; }
    } else if (bSeam > 0.5) bCol *= 0.66;
    bCol = mix(bCol, uGold, 0.14 * gFused);
    if (gFused > 0.5 && gCap > 0.5 && (bFace < 1.5 || (bFace > 3.5 && bFace < 4.5 && gCap > 2.5))) {
      bCol = mix(uGold, uGoldDeep, 0.2 * gGrain + 0.22 * (1.0 - vBUv.y));
      bShine = 0.1;
      if (gHigh > 0.5) bCol = mix(bCol, vec3(1.0), 0.55);
      else if (gLow > 0.5) bCol = mix(bCol, uGoldDeep, 0.6);
      if (bFace < 1.5) {
        vec2 gCell = vec2(mod(gCap - 1.0, 2.0), floor((gCap - 1.0) * 0.5));
        if (bFace > 0.5) gCell.x = 1.0 - gCell.x;
        vec2 gQ = (gCell + vBUv) * 0.5;
        vec4 gF = bFigure(11.0, gQ);
        if (gF.r > 0.5) {
          bCol = bFigure(11.0, gQ - bOff * ${(DEEP / 2).toFixed(4)} * bNear).r > 0.5 ? uGoldDeep * 0.3 : uGoldDeep * 0.75;
          bShine = 0.0;
        } else if (gF.a > 0.6 && dot(gF.gb - 0.5, bSun.xy) > 0.0) bCol = mix(bCol, vec3(1.0), 0.5);
      }
    }
  `;

  /**
   * what makes a gem a gem and not a painted box (.local/sandbox/gems-passport.md): the light goes through it. its rounded rims and corners are thin, so they are the
   * lightest of it; it has no dark side (most of its colour is its own light, the sun adds the rest); its light breathes, each stone in its own time; and one step of
   * the number's grid round the figure is its rim, even all the way round
   */
  const through = `
    vec3 gSoft = normalize(vNormal);
    float gRound = clamp((1.0 - dot(gSoft, bNv)) / 0.29, 0.0, 1.0);
    float gFres = pow(1.0 - clamp(dot(gSoft, bLook), 0.0, 1.0), 2.0);
    vec2 gMid = abs(vBUv - 0.5);
    float gThin = max(gRound, smoothstep(0.3, 0.47, max(gMid.x, gMid.y)));
    float gBreath = 1.0 + 0.1 * sin(uBlockTime * 2.094 + bSeed * 6.28);
    vec2 gFar = vBUv - 0.5 - bOff * 0.3 * uBlockNear;
    vec2 gNigh = vBUv - 0.5 + bOff * 0.1 * uBlockNear;
    float gCore = smoothstep(0.5, 0.0, length(vBUv - 0.5 - bOff * 0.18 * uBlockNear));
    float gClear = 1.0 - bHas * step(0.02, max(bAt.a, bAt.r));
    // the belts of a beam of ten and the seams of a slab of a hundred: a thin dark line where two cells of it meet (not on its own rounded rim)
    // (thin and shallow: a beam is one ingot with ten marks on it, a slab one slab with a fine grid, not a pile of gems; so a cell of it has no light rim of its own)
    float gBelt = mod(bFlags, 2.0) * step(min(bRim.x, bRim.y), 0.013) * (1.0 - gRound);
    gThin = max(gRound, (gThin - gRound) * (1.0 - 0.85 * mod(bFlags, 2.0)));
    // (one step of the figure's own grid, whatever the size of the figures of this number: the rim is then one step wide everywhere, and never ragged)
    float gStepP = (bNumber < 10.5 ? ${SMALLER[0].toFixed(2)} : bNumber < 100.5 ? ${SMALLER[1].toFixed(2)} : ${SMALLER[2].toFixed(2)}) / ${DIGIT_GRID}.0;
    float gRimAt = 0.0;
    float gUnder = 0.0;
    float gOver = 0.0;
    if (bHas > 0.5 && length(bP - 0.5) < bOpen + 0.06) {
      gOver = step(0.5, bFigure(bNumber, bP + vec2(0.0, gStepP)).r);
      gUnder = step(0.5, bFigure(bNumber, bP - vec2(0.0, gStepP)).r);
      gRimAt = max(max(gOver, gUnder), max(step(0.5, bFigure(bNumber, bP + vec2(gStepP, 0.0)).r), step(0.5, bFigure(bNumber, bP - vec2(gStepP, 0.0)).r)));
    }
    // the gloss of a polished stone: a narrow long one on its upper rounding, and a small star that goes over the face as the camera goes round
    float gGloss = step(bFace, 3.5) * smoothstep(0.895, 0.915, vBUv.y) * smoothstep(0.955, 0.935, vBUv.y) * smoothstep(0.13, 0.2, vBUv.x) * smoothstep(0.87, 0.6, vBUv.x);
    vec2 gStarAt = vBUv - 0.5 - vec2(0.24, 0.2) - bOff * 0.38 * uBlockNear;
    float gStar = clamp(1.0 - abs(gStarAt.x * gStarAt.y) * 5000.0 - length(gStarAt) * 13.0, 0.0, 1.0) * gClear * step(max(gMid.x, gMid.y), 0.44);
  `;

  const kinds: Record<BlockKind, string> = {
    amber: `${gem}${cut}${through}
      // sun amber: thick honey seen against the light. the middle of a face is deep honey with a soft light core in it, the thin rims are gold, the roundings nearly yellow light
      // (the owner, 27.12.2026: by day it was a dense ginger brown, while at night it is right. by day it is the same lit stone: lighter and more golden, its core seen,
      // its rims and roundings brighter; gold, never lemon)
      float gDay = 1.0 - uBlockNight;
      vec3 bCol = mix(uAmberDeep, uAmber, 0.45 + 0.2 * gDay + (0.45 - 0.1 * gDay) * gCore);
      bCol = mix(bCol, uAmberLight, 0.5 * gDay * gCore * gCore);
      bCol = mix(bCol, uAmberLight, (0.8 + 0.15 * gDay) * gThin);
      bCol = mix(bCol, uAmberGlow, (0.55 + 0.25 * gDay) * gRound * gRound + 0.3 * gFres);
      bCol = mix(bCol, uAmberDeep * 0.75, 0.45 * gBelt);
      // far inside it three small bubbles, each a thin ring of light with a point on it; near under the face a dark twig and gold dust at a lower corner; each stone has its own
      for (int k = 0; k < 3; k++) {
        vec2 gHome = vec2(bHash(vec2(bSeed * 91.0 + float(k), bFace + 1.0)), bHash(vec2(bSeed * 37.0 + float(k) * 3.0, bFace + 7.0))) * 0.56 - 0.28;
        float gWide = 0.045 + 0.03 * bHash(vec2(bSeed * 13.0, float(k)));
        float gFrom = length(gFar - gHome);
        bCol = mix(bCol, uAmberGlow, 0.85 * gClear * min(1.0, smoothstep(0.016, 0.005, abs(gFrom - gWide)) + smoothstep(0.016, 0.006, length(gFar - gHome - vec2(-0.4, 0.4) * gWide))));
      }
      float gTurn = bSeed * 6.28 + bFace;
      vec2 gTwigAt = mat2(cos(gTurn), -sin(gTurn), sin(gTurn), cos(gTurn)) * (gNigh - vec2(bHash(vec2(bSeed, 21.0)) - 0.5, bHash(vec2(bSeed, 22.0)) - 0.5) * 0.3);
      float gTwig = smoothstep(0.012, 0.004, abs(gTwigAt.y - 0.03 * sin(gTwigAt.x * 22.0))) * step(abs(gTwigAt.x), 0.15);
      gTwig = max(gTwig, smoothstep(0.01, 0.003, abs(gTwigAt.y - 0.02 - (gTwigAt.x - 0.03) * 0.8)) * step(abs(gTwigAt.x - 0.07), 0.04));
      bCol = mix(bCol, uAmberDeep * 0.45, 0.8 * gTwig * gClear);
      vec2 gDustAt = gNigh - vec2(0.27, -0.3) * (bHash(vec2(bSeed, 31.0)) > 0.5 ? vec2(1.0, 1.0) : vec2(-1.0, 1.0));
      float gDust = step(0.86, bHash(floor(gNigh * 70.0) + bSeed * 5.0)) * smoothstep(0.2, 0.02, length(gDustAt));
      bCol = mix(bCol, uAmberGlow, 0.8 * gDust * gClear);
      bCol = mix(bCol, vec3(1.0), max(0.9 * gGloss, gStar));
      float bShine = 0.4 * gGloss + 0.6 * gStar + 0.25 * gRound;
      // the number is cut into it and the light of the stone burns in the cut: its floor is gold white, the lightest of the stone; its rim is deep honey, one step wide
      // (the stroke is even: the figure as it stands on the face, the shade of the cut's upper wall one step wide inside it)
      if (bAt.r > 0.5 && length(bP - 0.5) < bOpen) {
        // (the amber of what is left over, the second sort: its number is dark, burnt into it, and gives no light)
        bCol = uBlockSort > 0.5 ? uAmberDeep * (gOver < 0.5 ? 0.22 : 0.34) : gOver < 0.5 ? uAmberDeep * 0.6 : mix(uAmberGlow, vec3(1.0), 0.6);
        bShine = gOver < 0.5 || uBlockSort > 0.5 ? 0.0 : 0.5 + 0.6 * uBlockNight;
      } else if (gRimAt > 0.5) { bCol = uBlockSort > 0.5 ? mix(bCol, uAmberGlow, 0.5) : uAmberDeep * 0.62; bShine = 0.0; }
      ${gemEnd}
      diffuseColor.rgb = bCol * 0.42;
      // (and it glows more quietly than the treasure that is dealt)
      bEmit = bCol * ((0.62 + 0.16 * uBlockNight) * gBreath * (uBlockSort > 0.5 ? 0.6 : 1.0) + bShine + vState.y);
    `,
    moon: `${gem}${cut}${through}
      // moonstone (the owner, 27.12.2026: less of a light, more of a moonstone, and never a better ice than the floes). its body is warm: pearl white, a grey lilac shade
      // toward its rims, no blue in it. smooth as a pebble: no cracks, no bubbles, no frost. a few thin threads lie in it aslant, the layers of the stone
      // (the coordinator, 27.12.2026, after the sheet gem3: an even white cube with a dark printed number is a die. so it has depth: its rims and its roundings are dense
      // milk white, and the middle of a face is half clear, grey with a little blue, a third darker: the look goes into the thick of it, and the threads are seen there)
      float gFromMid = max(gMid.x, gMid.y) * 0.7 + length(vBUv - 0.5 - bOff * 0.1 * uBlockNear) * 0.3;
      float gThick = 1.0 - smoothstep(0.16, 0.44, gFromMid);
      gThick *= 1.0 - gRound;
      // (the owner, 27.12.2026: a little lighter by day, the middle of a face was greyish; the depth stays)
      float gDay = 1.0 - uBlockNight;
      vec3 bCol = mix(uMoon, uMoonDeep, (0.95 - 0.33 * gDay) * gThick);
      bCol = mix(bCol, uMoonDeep * 0.8, 0.45 * gBelt);
      // three thin threads aslant, side by side, none across them (a grid of them read as a window)
      float gAcross = dot(gFar, vec2(0.52, 0.85)) * 4.5 + (bSeed - 0.5) * 0.6;
      float gThread = smoothstep(0.07, 0.025, abs(fract(gAcross + 0.5) - 0.5)) * step(abs(gAcross), 1.5) * gThick * gClear;
      bCol = mix(bCol, vec3(1.0), 0.55 * gThread);
      // its sheen is the only strong blue of it, and it is a glow, not a line: one wide soft patch of blue light inside the stone, a third of the face across, which swims
      // over the face as the camera goes round (on one face it is at the right, on the next at the left); only at its edge a thin rim of rose and of violet
      vec2 gGlowAt = vBUv - 0.5 - clamp(bOff * 0.24 * uBlockNear, -0.26, 0.26) -(vec2(bHash(vec2(bSeed, 51.0)), bHash(vec2(bSeed, 52.0))) - 0.5) * 0.2;
      float gGlowFar = length(gGlowAt * vec2(1.0, 0.8));
      float gSheen = exp(-pow(gGlowFar / 0.2, 2.0)) * (1.0 - 0.7 * gRound);
      float gRainbow = exp(-pow((gGlowFar - 0.3) / 0.035, 2.0)) * (1.0 - 0.7 * gRound);
      bCol = mix(bCol, gGlowAt.x + gGlowAt.y > 0.0 ? vec3(1.0, 0.62, 0.86) : vec3(0.68, 0.56, 1.0), 0.4 * gRainbow);
      bCol = mix(bCol, mix(uMoonNight, vec3(1.0), 0.3 * gSheen * gSheen), 0.85 * gSheen);
      // polished: a sharp white gloss on its upper rounding and on its rims, and the small star
      float gSharp = max(gGloss, smoothstep(0.45, 0.75, gRound) * step(0.0, dot(gSoft, bSun.x * bTv + bSun.y * bBv + bSun.z * bNv) - 0.35));
      bCol = mix(bCol, vec3(1.0), max(0.95 * gSharp, gStar));
      float bShine = 0.25 * gSharp + 0.4 * gStar + (0.2 + 0.4 * uBlockNight) * (gSheen + 0.3 * gRainbow);
      // the number is the same light: cut in, and the blue of the stone shines out of the cut, the bluest and the brightest of it; its rim is deep blue, one step wide,
      // and the shade of the cut's upper wall lies one step inside it
      float gLit = 0.0;
      if (bAt.r > 0.5 && length(bP - 0.5) < bOpen) {
        // (the owner, 27.12.2026: by day the figure was pale and held by its rim alone. by day its floor is a deep full blue, far darker and bluer than the body, and it
        // does not shine; at night it is the light it was)
        bCol = gOver < 0.5 ? mix(mix(uMoonInk, uMoonShade, 0.45), mix(uMoonShade, uMoonNight, 0.35), uBlockNight) : mix(uMoonInk, mix(uMoonNight, vec3(0.55, 0.85, 1.0), 0.25 * gUnder), uBlockNight);
        bShine = gOver < 0.5 ? 0.0 : -0.12 * gDay + 0.65 * uBlockNight;
        gLit = 1.0;
      } else if (gRimAt > 0.5) {
        // (the coordinator, 27.12.2026: a dark rim round a dark figure closed the openings of 6 and 8 by day. the figure is the floe's own, stroke for stroke; by day its
        // rim, one step outside it, is a light edge of the stone, which makes nothing thicker; at night, round the lit figure, it is the deep blue it was)
        // (round the white light of the number of an answer the rim is deep blue by day too: a white figure on the pearl stone with a light rim was not read)
        float gDarkRim = max(uBlockNight, step(3.5, bFlags));
        bCol = mix(mix(bCol, vec3(1.0), 0.55), uMoonShade, gDarkRim);
        bShine = 0.0;
        gLit = gDarkRim;
      }
      ${gemEnd}
      // (by day it has hardly a light of its own: the sun lights it, and a little of that light comes through to its far side, so it has no dark side. at night it is
      // quiet: its body stays milk, and what gives light is its glow and its number)
      diffuseColor.rgb = bCol * (gLit > 0.5 ? 0.8 - 0.2 * gDay : 0.68 + 0.05 * gDay);
      bEmit = bCol * ((gLit > 0.5 ? 0.2 : 0.2 + 0.3 * uBlockNight * gBreath) + bShine + vState.y);
    `,
    stone: `${cut}
      // a hewn stone of a wall: sandstone, slate or a green stone (the sort of the stuff), its grain in layers, each stone its own
      vec3 sBase = uBlockSort < 0.5 ? uStoneSand : uBlockSort < 1.5 ? uStoneSlate : uBlockSort < 2.5 ? uStoneGreen : uStoneFlag;
      float sGrain = bHash(bTexel + bSeed * 53.0 + bFace * 11.0);
      float sBand = bNoise(vec2(vBUv.x * 3.0 + bSeed * 9.0, vBUv.y * 9.0 + bSeed * 31.0 + bFace));
      vec3 bCol = sBase * (0.86 + 0.16 * sGrain + 0.14 * (sBand - 0.5));
      // the joint of mortar round the face lies deeper, and the stone is dressed to a bevel beside it: bright above and at the left, dark below and at the right
      // (a rounded beam or slab of stone is one stone: between its cells there is no mortar, only a thin scored line)
      #ifdef BLOCK_ROUND
        float sWhole = mod(bFlags, 2.0);
      #else
        float sWhole = 0.0;
      #endif
      if (sWhole > 0.5) bCol *= 1.0 - 0.3 * step(min(bRim.x, bRim.y), 0.013);
      else if (bEdge < 0.5) bCol = uStoneMortar * (0.85 + 0.3 * sGrain);
      else if (bEdge < 1.5) bCol *= (bTexel.y > 13.5 || bTexel.x < 1.5) ? 1.2 : 0.76;
      if (bChip > 0.5) bCol *= 0.8;
      // moss on the foot of some stones
      float sMoss = step(0.6, bHash(vec2(bSeed, 12.0))) * step(bNoise(vBUv * 5.0 + bSeed * 40.0), 0.42) * step(vBUv.y, 0.45) * step(bFace, 3.5) * step(0.5, bEdge);
      bCol = mix(bCol, uStoneMoss * (0.8 + 0.4 * sGrain), 0.75 * sMoss);
      // the number is carved deep
      if (bIn > 0.5) bCol = bWall > 0.5 ? sBase * (bLit > 0.0 ? mix(0.7, 1.1, bLit) : mix(0.7, 0.3, -bLit)) * mix(1.0, 0.8, bDeep) : sBase * (0.34 - 0.14 * bShade);
      else if (bLip > 0.5) bCol = mix(sBase, vec3(1.0), 0.5);
      diffuseColor.rgb = bCol;
      bEmit = bCol * vState.y;
    `,
    crate: `${cut}
      // a crate: boards with gaps between them, posts at its sides, iron on its corners, a handle of rope on each side, and its number burnt into the wood
      float cGrain = bHash(vec2(floor(bTexel.x * 0.34) + bSeed * 9.0, bTexel.y) + bFace * 3.0);
      float cBoard = floor(bTexel.y / 4.0);
      vec3 bCol = mix(uCrateWood, uCrateDark, 0.1 + 0.26 * cGrain + 0.16 * bHash(vec2(cBoard, bSeed * 5.0 + bFace)));
      if (mod(bTexel.y, 4.0) < 0.5 && bTexel.y > 0.5) bCol = uCrateDark * 0.55;
      if (bTexel.x < 1.5 || bTexel.x > 13.5 || bTexel.y < 0.5 || bTexel.y > 14.5) bCol = mix(uCrateWood, uCrateDark, 0.45 + 0.2 * cGrain);
      vec2 cCorner = min(bTexel, 15.0 - bTexel);
      if (cCorner.x + cCorner.y < 3.5) bCol = uCrateIron * (cCorner.x + cCorner.y < 2.5 && cCorner.x + cCorner.y > 1.5 ? 1.5 : 0.9 + 0.3 * cGrain);
      if (bFace > 1.5 && bFace < 3.5) {
        vec2 cR = (floor(vBUv * 32.0) + 0.5) / 32.0 - vec2(0.5, 0.64);
        if (abs(length(cR) - 0.19) < 0.035 && cR.y < 0.03) bCol = uCrateRope * (0.8 + 0.3 * cGrain);
      }
      if (bSeam > 0.5) bCol *= 0.6;
      // the number is burnt in: black in the cut, and round it a plate of pale planed wood, scorched brown at the very edge of the figure, so it is read on the boards
      // (a tag of pale planed wood is nailed on the boards, two nails at its upper corners, its upper rim light and a shade under it, so it stands out of them; the number is burnt on
      // it with a thick stroke, dark brown, the rim of the burn scorched ginger; and the tag keeps its light at night, as the frost of a floe does)
      float cTag = 0.0;
      vec2 cFrom = abs(bP - 0.5);
      if (bHas > 0.5 && max(cFrom.x, cFrom.y) < 0.44) {
        cTag = 1.0;
        vec2 cT = floor(bP * 32.0);
        bCol = uCrateTag * (0.94 + 0.06 * bHash(vec2(cT.x * 0.3, cT.y) + bSeed * 3.0));
        if (bP.y > 0.5 + 0.38) bCol = vec3(1.0);
        else if (bP.y < 0.5 - 0.38 || cFrom.x > 0.4) bCol = mix(uCrateTag, uCrateDark, 0.45);
        if (abs(cFrom.x - 0.33) < 0.035 && abs(bP.y - 0.83) < 0.035) bCol = uCrateIron;
        if (bIn > 0.5) bCol = uCrateBurn * (bWall > 0.5 && bLit > 0.0 ? 1.5 : 1.0);
        else if (bAt.a > 0.78) bCol = mix(uCrateScorch, uCrateBurn, 0.2);
        else if (bAt.a > 0.5) bCol = mix(uCrateTag, uCrateScorch, 0.5);
      } else if (bHas > 0.5 && max(cFrom.x, cFrom.y + 0.03) < 0.48 && bP.y < 0.5) bCol *= 0.6;
      diffuseColor.rgb = bCol;
      bEmit = bCol * (vState.y + cTag * 0.42 * uBlockNight);
    `,
    toy: `${cut}
      vec3 bFaceCol = diffuseColor.rgb;
      if (bIn > 0.5) diffuseColor.rgb = bWall > 0.5 ? bFaceCol * (bLit > 0.0 ? mix(0.7, 1.04, bLit) : mix(0.7, 0.3, -bLit)) * mix(1.0, 0.8, bDeep) : bFaceCol * (0.44 - 0.16 * bShade);
      else if (bLip > 0.5) diffuseColor.rgb = mix(bFaceCol, vec3(1.0), 0.42);
    `,
    heat: `${cut}
      // the crust, each texel its own shade, lighter where its edge is worn
      float bGrain = bHash(bTexel + bSeed * 61.0 + bFace * 13.0);
      vec3 bCrust = mix(uHeatCrust, uHeatWorn, 0.18 + 0.4 * bGrain * bGrain + (bEdge < 0.5 ? 0.35 : 0.0) + 0.5 * bChip) * (1.0 - 0.45 * bSeam);
      // the net of cracks: the level lines of a noise, each stone its own, in fine steps; lava in them, the brightest in their middle, and it breathes
      vec2 bFine = (floor(vBUv * 32.0) + 0.5) / 32.0;
      float bHill = bNoise(bFine * 1.7 + vec2(bSeed * 57.0 + bFace * 3.7, bSeed * 23.0));
      float bHill2 = bNoise(bFine * 2.6 + vec2(bSeed * 11.0, bSeed * 91.0 + bFace * 5.1));
      float bLine = min(abs(bHill - 0.5), abs(bHill2 - 0.5) * 2.2);
      float bWide = bFace > 3.5 && bFace < 4.5 ? 0.05 : 0.03;
      float bCrack = step(bLine, bWide) * (1.0 - step(0.25, bAt.a) * bHas);
      float bCore = step(bLine, bWide * 0.4);
      float bBreath = 0.62 + 0.38 * sin(uBlockTime * 4.2 + bSeed * 6.28 + bHill * 5.0);
      float bOut = clamp(vState.x, 0.0, 1.0);
      vec3 bLava = mix(uHeatLava, uHeatCore, bCore * bBreath * 0.8);
      vec3 bCol = mix(bCrust, bLava, bCrack);
      float bGlow = bCrack * bBreath * (0.75 + 0.5 * bCore);
      if (bIn > 0.5) {
        if (bWall > 0.5) {
          // the walls of the crack: crust at the face, lit by the lava from below
          bCol = mix(bCrust * 0.6, uHeatLava, bDeep * 0.8);
          bGlow = bDeep * 0.7;
        } else {
          // the floor: the brightest lava, a yellow-white core in the middle of the stroke, and it flows
          float bRun = bHash(floor((bFloor + vec2(0.0, -uBlockTime * 0.16)) * 16.0) + bSeed);
          bCol = mix(uHeatLava, uHeatCore, clamp(0.55 + 0.45 * step(0.8, bAt.r) + 0.2 * bRun, 0.0, 1.0) * (1.0 - 0.55 * bShade));
          bGlow = (1.15 + 0.25 * bRun) * (1.0 - 0.5 * bShade);
        }
      } else if (bHas > 0.5 && bAt.a > 0.25) bCol = bCrust * 0.78;
      // gone out: grey ash, a last red in the cracks
      bCol = mix(bCol, mix(uHeatAsh * (0.6 + 0.5 * bGrain), uHeatLava * 0.5, bCrack * (1.0 - bOut)), bOut);
      bGlow *= (1.0 - bOut) * (1.0 + vState.y);
      diffuseColor.rgb = bCol * (1.0 - 0.75 * min(1.0, bGlow));
      bEmit = bCol * bGlow;
    `,
    ice: `
      // the number: a growth of frost that stands out of the face. the look comes first to its top, then to its side, then to the face
      vec4 bTop = bHas > 0.5 ? bFigure(bNumber, bP + bOffP * ${HIGH.toFixed(3)} * bCome * bNear) : vec4(0.0, 0.5, 0.5, 0.0);
      float bOn = step(0.5, bTop.r) * step(length(bP - 0.5), bOpen);
      float bSide = 0.0;
      vec2 bSlope = bTop.gb - 0.5;
      vec4 bAt = bHas > 0.5 ? bFigure(bNumber, bP) : vec4(0.0, 0.5, 0.5, 0.0);
      if (bOn < 0.5 && bHas > 0.5 && bNear > 0.5) {
        for (int k = 2; k >= 1; k--) {
          vec4 s = bFigure(bNumber, bP + bOffP * (${HIGH.toFixed(3)} * bCome * float(k) / 3.0));
          if (s.r > 0.5 && length(bP - 0.5) < bOpen) {
            bSide = 1.0;
            bSlope = s.gb - 0.5;
            break;
          }
        }
      }
      vec2 bSunWay = normalize(bSunP + vec2(0.0001));
      float bLit = -dot(normalize(bSlope + vec2(0.0001)), bSunWay);
      // the shade of the frost on the face, away from the sun
      float bShade = bHas * (1.0 - bOn) * (1.0 - bSide) * step(0.5, bFigure(bNumber, bP + bSunWay * 0.06).r) * step(length(bP - 0.5), bOpen);
      // the body: clear at the rim of a face and deep in its middle, with what is behind it mixed in (the ground under a look from above, the sky under a level one)
      // (no frame round the face: the depth is the same all over it, a little deeper toward its foot)
      float bThick = 1.0;
      vec3 bCol = mix(uIceClear, uIceDeep, 0.5 + 0.22 * (1.0 - vBUv.y) * step(bFace, 3.5));
      vec3 bWorldLook = normalize(cameraPosition - vBWorld);
      vec3 bBehind = mix(uBlockSky, uBlockGround, clamp(bWorldLook.y * 1.6 + 0.25, 0.0, 1.0));
      bCol = mix(bCol, bBehind * vec3(0.72, 0.9, 1.08), 0.34 * bThick);
      // the inner layers slide under the face as the camera goes round: white cracks (two planes, each floe its own, broken along their length) and bubbles, a deeper layer fainter
      float bInner = 0.0;
      for (int k = 0; k < 2; k++) {
        float deep = k == 0 ? 0.16 : 0.4;
        vec2 u = (floor((vBUv - bOff * deep * uBlockNear) * 32.0) + 0.5) / 32.0 - 0.5;
        float turn = bHash(vec2(bSeed + float(k) * 0.37, bFace + 9.0)) * 3.1416;
        vec2 way = vec2(cos(turn), sin(turn));
        float off = (bHash(vec2(bSeed + float(k) * 0.71, bFace + 4.0)) - 0.5) * 0.5;
        float along = dot(u, vec2(-way.y, way.x));
        float line = step(abs(dot(u, way) - off - 0.07 * sin(along * 9.0 + bSeed * 40.0)), 0.026) * step(0.22, bHash(vec2(floor(along * 7.0 + bSeed * 30.0), float(k) + bFace)));
        float bubble = step(0.965, bHash(floor((u + 0.5) * 16.0) + bSeed * 77.0 + float(k) * 5.0));
        bInner = max(bInner, max(line, bubble * 0.8) * (k == 0 ? 0.85 : 0.45));
      }
      bCol = mix(bCol, uIceEdge, bInner * bThick);
      // round the frost the ice is clearer and darker, so the number is read
      bCol = mix(bCol, uIceDeep * 0.82, bHas * bAt.a * 0.55 * step(length(bP - 0.5), bOpen + 0.1));
      float bShine = 0.0;
      // a bright edge all round the face, with a cut corner of light
      if (bSeam > 0.5) bCol = mix(bCol, uIceShade, 0.55);
      else if (bEdge < 0.5) { bCol = mix(bCol, uIceEdge, 0.62); bShine = 0.12; }
      else if (bEdge < 1.5) bCol = mix(bCol, uIceEdge, 0.25);
      // a chipped corner: a facet of deeper ice
      if (bChip > 0.5) bCol = mix(bCol, uIceShade, 0.4);
      // a dusting of snow on top
      if (bFace > 3.5 && bFace < 4.5 && bHash(bTexel + bSeed * 19.0) > 0.52) bCol = mix(bCol, uIceEdge, 0.8);
      // the glints: two small stars on a face, which flash now and then and move with the look
      for (int k = 0; k < 2; k++) {
        vec2 spot = vec2(bHash(vec2(bSeed + float(k), bFace + 21.0)), bHash(vec2(bSeed + float(k), bFace + 33.0))) * 0.7 + 0.15 + bOff * 0.12;
        vec2 away = abs(bTexel - floor(spot * 16.0));
        float star = step(away.x + away.y, 1.0) + step(away.x + away.y, 0.0);
        float flash = pow(max(0.0, sin(uBlockTime * (1.3 + bHash(vec2(bSeed, float(k))) * 1.7) + bSeed * 40.0 + float(k) * 2.1 + bFace)), 10.0);
        bCol = mix(bCol, vec3(1.0), min(1.0, star * flash));
        bShine += star * flash * 0.45;
      }
      // wet near the heat: it shines, and drops run down it
      float bWet = clamp(vState.x, 0.0, 1.0);
      float bDrop = step(0.86, bHash(vec2(bTexel.x, bSeed * 13.0 + bFace))) * step(fract(vBUv.y * 1.5 + uBlockTime * (0.5 + bHash(vec2(bTexel.x, 3.0))) + bHash(vec2(bTexel.x, 8.0))), 0.14);
      bCol = mix(bCol, mix(uIceDeep, uIceEdge, bDrop), bWet * (0.16 + 0.6 * bDrop));
      bShine += bWet * bDrop * 0.15;
      if (bOn > 0.5) {
        // the top of the frost: white and matte, crystals of uneven light, the step at its edge lit on the side of the sun
        float bCrystal = bHash(floor(bP * ${DIGIT_GRID}.0) + bSeed * 31.0);
        bCol = mix(uIceEdge, vec3(1.0), 0.5 + 0.5 * bCrystal) * (bTop.r < 0.8 ? (bLit > 0.0 ? 1.0 : mix(1.0, 0.8, -bLit)) : 1.0);
        bShine = 0.16 + 0.1 * bCrystal;
      } else if (bSide > 0.5) {
        // the side of the frost: light toward the sun, the blue of deep ice away from it
        bCol = bLit > 0.0 ? mix(uIceClear, vec3(1.0), 0.5 + 0.5 * bLit) : mix(uIceClear, uIceShade, min(1.0, -bLit * 1.2));
        bShine = 0.0;
      } else if (bShade > 0.5) bCol = mix(bCol, uIceShade, 0.6);
      // its own cold light at night, a flash on it, and the warm light of the fires near it
      vec3 bWarm = vec3(0.0);
      for (int k = 0; k < ${FIRES}; k++) {
        vec3 d = uBlockFires[k].xyz - vBWorld;
        bWarm += uFireLight * uBlockFires[k].w / (1.0 + dot(d, d) * 0.55);
      }
      diffuseColor.rgb = bCol;
      // (by day the warm light is a tint and no more: ice lit to white loses its edges and its corners against the ground)
      bEmit = bCol * (bShine + vState.y) + uIceNight * bCol * 0.3 * uBlockNight + min(bWarm, vec3(0.9)) * bCol * (0.06 + 0.6 * uBlockNight);
    `,
  };

  /**
   * the number of an answer (the flag 4 of a block): the figure itself gives a warm white light, the same on every stuff, which breathes a little; the stuff round it and
   * the rim of the figure stay as they are
   */
  const answer = `
    if (bFlags > 3.5 && bHas > 0.5) {
      vec4 wAt = bFigure(bNumber, bP);
      if (wAt.r > 0.5 && length(bP - 0.5) < bOpen) {
        vec3 wWarm = vec3(1.0, 0.95, 0.8);
        diffuseColor.rgb = wWarm * 0.75;
        bEmit = wWarm * (0.7 + 0.25 * uBlockNight + 0.12 * sin(uBlockTime * 3.1));
      }
    }
  `;

  const material = (kind: BlockKind, toy?: { map: THREE.Texture; colour: number }, sort = 0, round = false): THREE.MeshLambertMaterial => {
    const m = new THREE.MeshLambertMaterial(toy ? { map: toy.map, color: toy.colour } : {});
    m.defines = { CHIP: kind === "heat" ? "0.22" : "0.16", ...(round ? { BLOCK_ROUND: "" } : {}) };
    const own = { uBlockSort: { value: sort } };
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, own);
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\nattribute vec4 aBlock;\nattribute vec4 aState;\n#ifdef BLOCK_ROUND\nattribute vec3 aFace;\n#endif\n${given}`).replace("#include <begin_vertex>", vertex);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <map_pars_fragment>", pars)
        .replace("#include <map_fragment>", `#include <map_fragment>\n${begin}\n${kinds[kind]}\n${answer}`)
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += bEmit;");
    };
    m.customProgramCacheKey = () => `world-block-${kind}${round ? "-round" : ""}`;
    m.userData.block = kind;
    made.push(m);
    return m;
  };

  return {
    digits,
    material,
    attributes(shape, count) {
      const block = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
      const state = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
      block.setUsage(THREE.DynamicDrawUsage);
      state.setUsage(THREE.DynamicDrawUsage);
      shape.setAttribute("aBlock", block);
      shape.setAttribute("aState", state);
      return { block, state };
    },
    update(time, night, near, fires) {
      uniforms.uBlockTime.value = time;
      uniforms.uBlockNight.value = night;
      uniforms.uBlockNear.value = near ? 1 : 0;
      uniforms.uBlockSky.value.copy(skyDay).lerp(skyNight, night);
      uniforms.uBlockFires.value.forEach((v, k) => {
        const f = fires[k];
        if (f) v.set(f.at[0], f.at[1], f.at[2], f.bright);
        else v.set(0, 0, 0, 0);
      });
    },
    dispose() {
      digits.dispose();
      made.forEach((m) => m.dispose());
    },
  };
}
