import type { Rect } from "./guest";
import { PLATFORM_HALF } from "./layout";
import { makeRng, seedOf } from "./rng";
import { boxesOf } from "./solids";
import { GROUND_TOP, type Item, type PlotWord } from "./vocabulary";

/**
 * the blades of grass that stand on the lawn (the owner, 23.12.2026: the way of Ghost of Tsushima, made for WebGL2 and the points of this world). the numbers and the rules, with no
 * three.js: grassView.ts draws them.
 *
 * - a blade is a card of four points with a picture of two or three pixel blades on it, turned to the camera. it is one copy of one shape: where it stands, how tall it is, how it
 *   leans and its tint the shader counts from the number of the copy and the place of its tile. the processor keeps nothing for a blade.
 * - the lawn is cut in square tiles; a tile is one call to the screen, and a tile the camera does not see is not drawn.
 * - near the camera every blade is drawn, farther fewer (the first of a tile's numbers, which lie evenly over it), and beyond `reach` none: the grass of the ground's picture is there.
 * - the blades stand in clumps: the blades of a clump lean the same way, are about as tall, and have one tint.
 * - one picture of noise is the wind (wind.ts): the tops lean in waves.
 * - where grass grows is a small picture of the ground (`grassMask`): the lawns, with no grass on what the picture of the village and its guests lay on the ground (a path, the
 *   square, a house, a plot, the water, the castle's stones). it grows in patches, thicker and thinner and taller and lower by the noise of the ground, and thins toward every edge.
 * - how many blades there are follows the quality (world/quality.ts, `blades`): at 0 there are none.
 */

export const GRASS = {
  /** the side of a tile, in blocks: twenty keeps a camera to at most fourteen tiles (sixteen would be twenty-one calls, for a few triangles fewer) */
  tile: 20,
  /** the cards to a block of lawn where the grass is thickest, at the camera, at the best quality (the owner, 23.12.2026: patches, not a carpet; it was 3 to every block) */
  perBlock: 1.75,
  /** every card is drawn within `near` blocks of the camera; farther the share falls to `far` at `reach - fade`, and to none at `reach` */
  near: 9,
  reach: 24,
  fade: 4,
  far: 0.25,
  /**
   * the patches (23.12.2026: the grass is uneven, as a wild one is): how thick the grass is at a point is two waves of noise fixed to the ground, a broad one
   * (`patch` blocks) and a small one (`tuft`), the small one weighing `tuftShare`. below `thin` of the noise only the sparse grass grows (`sparse` of the thickest), above `thick` all of it
   */
  patch: 9,
  tuft: 2.6,
  tuftShare: 0.35,
  thin: 0.32,
  thick: 0.7,
  sparse: 0.07,
  /** how tall the blades of a place are is a third wave of noise, of `tallPatch` blocks: the lowest places have blades `low` of the height they would have */
  tallPatch: 6,
  low: 0.45,
  /** the grass thins over this many blocks to the edge of its lawn, so it never ends in a line; and over `byThings` blocks to whatever stands on it (a path, a house), so a narrow strip between them keeps its grass */
  edge: 2.5,
  byThings: 1,
  /** the size of a card: its width, and its height from the least to the most (blocks) */
  width: 0.5,
  height: [0.34, 0.72] as readonly [number, number],
  /** the side of a clump, in blocks */
  clump: 2.4,
  /** the points of the picture of where grass grows, to a block */
  maskPerBlock: 2,
  /** the ground a thing lays down keeps the grass off it and this much round it, so no card leans over a path */
  margin: 0.3,
  /** a thing whose foot is lower than this over the top of the ground keeps the grass off the ground under it */
  foot: 0.6,
} as const;

/**
 * the grass of the new look (src/look), where it differs: soft tufts in the colours of the painted ground, not thin dark blades. the cards stand in tufts of `tuft`, within `spread`
 * blocks of the tuft's middle; a card is `width` wide and has three to five broad blades painted on it (`tuftPixels`). the open lawn has `open` of the old thickness, and within `hug`
 * blocks of whatever stands on the ground (a wall, a fence, a trunk, the water, the edge of a path) the grass is at least `hugThick` of the thickest, so it gathers at the feet of things
 */
export const GRASS_NEW = {
  tuft: 2,
  spread: 0.17,
  width: 0.66,
  height: [0.3, 0.6] as readonly [number, number],
  open: 0.6,
  hug: 2,
  hugThick: 0.95,
  /** the grass is whole this near a thing (blocks): the margin of the thing keeps the cards off it */
  byThings: 0.5,
} as const;

/** the cards of a whole tile at the best quality */
export const CARDS_PER_TILE = GRASS.tile * GRASS.tile * GRASS.perBlock;
/** a card is two triangles */
export const TRIANGLES_PER_CARD = 2;

/** the lawn of the village: its platform of tiles, from -18 to 17 each centred on a whole number */
export const PLATFORM_LAWN: Rect = { x0: -PLATFORM_HALF - 0.5, x1: PLATFORM_HALF - 0.5, z0: -PLATFORM_HALF - 0.5, z1: PLATFORM_HALF - 0.5 };

/** where grass grows and where it does not, as a guest of the world says it of its ground (guest.ts, `grass`) */
export type GrassGround = { lawns: readonly Rect[]; bare: readonly Rect[] };

/** the things of a picture that lay nothing on the ground the grass minds: a flower stands in the grass, an animal and a picture on a wall touch no ground */
const STANDS_IN_GRASS: ReadonlySet<Item["kind"]> = new Set(["flower", "pet", "painting", "reward"]);
/** how far a bush of a picture reaches from its middle (bush.ts) */
const BUSH_REACH = 0.8;

const grown = (r: Rect, by: number): Rect => ({ x0: r.x0 - by, x1: r.x1 + by, z0: r.z0 - by, z1: r.z1 + by });

/** the ground the things of a picture lay down, where no grass grows: every box whose foot is on the ground, a bush, and the whole of a plot (built on or waiting), each with the margin round it */
export function bareOf(items: readonly Item[], plots: readonly PlotWord[] = []): Rect[] {
  const out: Rect[] = plots.map((p) => grown({ x0: p.at[0] - p.size[0] / 2, x1: p.at[0] + p.size[0] / 2, z0: p.at[1] - p.size[1] / 2, z1: p.at[1] + p.size[1] / 2 }, GRASS.margin));
  for (const item of items) {
    if (STANDS_IN_GRASS.has(item.kind)) continue;
    if (item.kind === "bush") {
      out.push(grown({ x0: item.at[0] - BUSH_REACH, x1: item.at[0] + BUSH_REACH, z0: item.at[2] - BUSH_REACH, z1: item.at[2] + BUSH_REACH }, GRASS.margin));
      continue;
    }
    for (const b of boxesOf(item)) {
      if (b.min[1] > GROUND_TOP + GRASS.foot) continue;
      out.push(grown({ x0: b.min[0], x1: b.max[0], z0: b.min[2], z1: b.max[2] }, GRASS.margin));
    }
  }
  return out;
}

/**
 * the picture of where grass grows: rows along x from `x0`, `z0`, a point `1 / perBlock` blocks. `data` is how thick the grass is at a point, one number to it, 0 none and 255 the
 * thickest; `tall` how tall its blades are, 0 the lowest and 255 the tallest
 */
export type GrassMask = { x0: number; z0: number; perBlock: number; width: number; height: number; data: Uint8Array; tall: Uint8Array };

/* ---------- the noise of the patches: fixed to the ground, the same every time, from a hash of the place and a seed ---------- */

/** a number from 0 to 1 for a point of a whole lattice and a seed */
function latticeHash(ix: number, iz: number, seed: number): number {
  let h = Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iz, 0x165667b1) ^ Math.imul(seed, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** smooth noise from 0 to 1 at a point, its waves `size` blocks long */
export function patchNoise(x: number, z: number, size: number, seed: number): number {
  const fx = x / size;
  const fz = z / size;
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const sx = tx * tx * (3 - 2 * tx);
  const sz = tz * tz * (3 - 2 * tz);
  const a = latticeHash(ix, iz, seed);
  const b = latticeHash(ix + 1, iz, seed);
  const c = latticeHash(ix, iz + 1, seed);
  const d = latticeHash(ix + 1, iz + 1, seed);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

/** the seeds of the three waves */
const SEED_PATCH = seedOf("grass patches");
const SEED_TUFT = seedOf("grass tufts");
const SEED_TALL = seedOf("grass heights");

/** how thick the grass is at a point of an open lawn, far from any edge: from `sparse` to 1 */
export function thicknessAt(x: number, z: number): number {
  const n = (1 - GRASS.tuftShare) * patchNoise(x, z, GRASS.patch, SEED_PATCH) + GRASS.tuftShare * patchNoise(x, z, GRASS.tuft, SEED_TUFT);
  const t = Math.max(0, Math.min(1, (n - GRASS.thin) / (GRASS.thick - GRASS.thin)));
  return GRASS.sparse + (1 - GRASS.sparse) * t * t * (3 - 2 * t);
}

/** how tall the blades are at a point: 0 the lowest, 1 the tallest */
export function tallnessAt(x: number, z: number): number {
  const t = patchNoise(x, z, GRASS.tallPatch, SEED_TALL);
  return t * t * (3 - 2 * t);
}

/** the steps of the distance on the points of the picture: along a row and corner to corner (the 3-4 chamfer, in thirds of a point) */
const STEP_STRAIGHT = 3;
const STEP_ACROSS = 4;

/**
 * how far each point of a picture is from the nearest point with no grass, in thirds of a point (`STEP_STRAIGHT` to a point), up to `most` points: two sweeps over the picture, one down
 * and one up. outside the picture there is no grass, so its edge counts as bare
 */
function distanceToBare(grows: Uint8Array, width: number, height: number, most: number): Uint16Array {
  // the picture with a frame of one bare point round it, so no step looks outside it
  const w = width + 2;
  const d = new Uint16Array(w * (height + 2));
  const far = most * STEP_STRAIGHT;
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) if (grows[j * width + i] > 0) d[(j + 1) * w + i + 1] = far;
  const last = (height + 1) * w;
  for (let n = w + 1; n < last; n++) {
    const v = d[n];
    if (v === 0) continue;
    let m = d[n - 1] + STEP_STRAIGHT;
    if (d[n - w] + STEP_STRAIGHT < m) m = d[n - w] + STEP_STRAIGHT;
    if (d[n - w - 1] + STEP_ACROSS < m) m = d[n - w - 1] + STEP_ACROSS;
    if (d[n - w + 1] + STEP_ACROSS < m) m = d[n - w + 1] + STEP_ACROSS;
    if (m < v) d[n] = m;
  }
  for (let n = last - 1; n > w; n--) {
    const v = d[n];
    if (v === 0) continue;
    let m = d[n + 1] + STEP_STRAIGHT;
    if (d[n + w] + STEP_STRAIGHT < m) m = d[n + w] + STEP_STRAIGHT;
    if (d[n + w + 1] + STEP_ACROSS < m) m = d[n + w + 1] + STEP_ACROSS;
    if (d[n + w - 1] + STEP_ACROSS < m) m = d[n + w - 1] + STEP_ACROSS;
    if (m < v) d[n] = m;
  }
  // back to the picture without its frame, in points
  const out = new Uint16Array(width * height);
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) out[j * width + i] = d[(j + 1) * w + i + 1];
  return out;
}

/**
 * the picture of where grass grows on the lawns, with none on the bare ground (a point is grass when its middle is): in patches, thicker and thinner by the noise of the ground, thinning
 * over `edge` blocks to the edge of the lawns and to the bare ground. every point of the lawns off the bare ground has some grass
 */
export function grassMask(lawns: readonly Rect[], bare: readonly Rect[], perBlock: number = GRASS.maskPerBlock, hug: boolean = false): GrassMask {
  if (lawns.length === 0) return { x0: 0, z0: 0, perBlock, width: 1, height: 1, data: new Uint8Array(1), tall: new Uint8Array(1) };
  const x0 = Math.min(...lawns.map((r) => r.x0));
  const z0 = Math.min(...lawns.map((r) => r.z0));
  const width = Math.max(1, Math.ceil((Math.max(...lawns.map((r) => r.x1)) - x0) * perBlock));
  const height = Math.max(1, Math.ceil((Math.max(...lawns.map((r) => r.z1)) - z0) * perBlock));
  const data = new Uint8Array(width * height);
  // a rect is laid point by point over the points whose middles are in it: the lawns first, then the bare ground over them
  const lay = (r: Rect, value: number) => {
    const i0 = Math.max(0, Math.ceil((r.x0 - x0) * perBlock - 0.5));
    const i1 = Math.min(width - 1, Math.floor((r.x1 - x0) * perBlock - 0.5));
    const j0 = Math.max(0, Math.ceil((r.z0 - z0) * perBlock - 0.5));
    const j1 = Math.min(height - 1, Math.floor((r.z1 - z0) * perBlock - 0.5));
    for (let j = j0; j <= j1; j++) data.fill(value, j * width + i0, j * width + i1 + 1);
  };
  lawns.forEach((r) => lay(r, 255));
  // how far each point is from the edge of the lawns, before the bare ground is laid, and then from the bare ground as well
  const edgePoints = GRASS.edge * perBlock;
  const thingPoints = (hug ? GRASS_NEW.byThings : GRASS.byThings) * perBlock;
  const hugPoints = GRASS_NEW.hug * perBlock;
  const fromEdge = distanceToBare(data, width, height, Math.ceil(edgePoints));
  // the edge of the lawns is not a thing the grass gathers at: only the bare ground laid inside them is
  const inner = hug ? data.slice() : null;
  bare.forEach((r) => lay(r, 0));
  const fromAny = distanceToBare(data, width, height, Math.ceil(hug ? Math.max(thingPoints, hugPoints) : thingPoints));
  const fromEdgeOnly = inner ? distanceToBare(inner, width, height, Math.ceil(hugPoints)) : null;
  // how thick and how tall, point by point: the noise of the ground, thinned toward the edges and the bare ground
  const noise = noiseOver(x0, z0, perBlock, width, height);
  const tall = new Uint8Array(width * height);
  const smooth = (t: number): number => t * t * (3 - 2 * t);
  for (let n = 0; n < data.length; n++) {
    if (data[n] === 0) continue;
    const fade = smooth(Math.min(1, fromEdge[n] / (edgePoints * STEP_STRAIGHT))) * smooth(Math.min(1, fromAny[n] / (thingPoints * STEP_STRAIGHT)));
    if (fromEdgeOnly) {
      // the new look: thinner in the open, and thick at the feet of things (not at the edge of the lawn, which is no thing)
      const near = fromAny[n] < fromEdgeOnly[n] ? 1 - smooth(Math.min(1, fromAny[n] / (hugPoints * STEP_STRAIGHT))) : 0;
      data[n] = Math.max(1, Math.round(Math.max(noise.thick[n] * GRASS_NEW.open, 255 * GRASS_NEW.hugThick * near) * fade));
      tall[n] = Math.max(noise.tall[n], Math.round(255 * near));
      continue;
    }
    data[n] = Math.max(1, Math.round(noise.thick[n] * fade));
    tall[n] = noise.tall[n];
  }
  return { x0, z0, perBlock, width, height, data, tall };
}

/** the noise of the last picture made: the noise is fixed to the ground, so a picture over the same ground made again (when only what stands on it changed) reads it from here */
let noiseKept: { key: string; thick: Float32Array; tall: Uint8Array } | null = null;

/** how thick (0 to 255) and how tall (0 to 255) the grass is at every point of a picture over open lawn */
function noiseOver(x0: number, z0: number, perBlock: number, width: number, height: number): { thick: Float32Array; tall: Uint8Array } {
  const key = `${x0},${z0},${perBlock},${width},${height}`;
  if (noiseKept?.key === key) return noiseKept;
  const thick = new Float32Array(width * height);
  const tall = new Uint8Array(width * height);
  for (let j = 0; j < height; j++) {
    const z = z0 + (j + 0.5) / perBlock;
    for (let i = 0; i < width; i++) {
      const x = x0 + (i + 0.5) / perBlock;
      thick[j * width + i] = 255 * thicknessAt(x, z);
      tall[j * width + i] = Math.round(255 * tallnessAt(x, z));
    }
  }
  noiseKept = { key, thick, tall };
  return noiseKept;
}

/** how thick the grass is at a point of the ground, by the picture, from 0 (none) to 1 (what the shader reads, point for point) */
export function thicknessOf(mask: GrassMask, x: number, z: number): number {
  const i = Math.floor((x - mask.x0) * mask.perBlock);
  const j = Math.floor((z - mask.z0) * mask.perBlock);
  if (i < 0 || j < 0 || i >= mask.width || j >= mask.height) return 0;
  return mask.data[j * mask.width + i] / 255;
}

/** whether grass grows at a point of the ground, by the picture (what the shader reads, point for point) */
export function growsAt(mask: GrassMask, x: number, z: number): boolean {
  const i = Math.floor((x - mask.x0) * mask.perBlock);
  const j = Math.floor((z - mask.z0) * mask.perBlock);
  if (i < 0 || j < 0 || i >= mask.width || j >= mask.height) return false;
  return mask.data[j * mask.width + i] > 0;
}

/** the share of a tile's cards drawn at a distance from the camera: all near, falling to `far`, and none at `reach` */
export function shareAt(distance: number): number {
  if (distance <= GRASS.near) return 1;
  const edge = GRASS.reach - GRASS.fade;
  if (distance <= edge) return 1 - ((1 - GRASS.far) * (distance - GRASS.near)) / (edge - GRASS.near);
  if (distance >= GRASS.reach) return 0;
  return (GRASS.far * (GRASS.reach - distance)) / GRASS.fade;
}

/** a tile of the lawn: its corner (the least x and z), and how thick the grass is where it is thickest in it, 0 to 1: no card of a higher rank than this share is ever kept */
export type Tile = { x: number; z: number; fill: number };

/** how far the camera is from the nearest point of a tile on the ground */
export function tileDistance(tile: Pick<Tile, "x" | "z">, camera: readonly [number, number, number]): number {
  const dx = Math.max(tile.x - camera[0], 0, camera[0] - (tile.x + GRASS.tile));
  const dz = Math.max(tile.z - camera[2], 0, camera[2] - (tile.z + GRASS.tile));
  return Math.hypot(dx, camera[1] - GROUND_TOP, dz);
}

/**
 * how many cards a tile draws for a camera at a distance and a quality: enough for its nearest point, none when the quality gives none. `fill` is how thick the grass of the tile is where
 * it is thickest: the shader keeps a card while its rank is below the share times the thickness, so a tile of thin grass asks for fewer
 */
export function cardsFor(distance: number, quality: number, fill: number = 1): number {
  const share = shareAt(distance) * Math.max(0, Math.min(1, quality)) * Math.max(0, Math.min(1, fill));
  return share <= 0 ? 0 : Math.min(CARDS_PER_TILE, Math.ceil(CARDS_PER_TILE * share));
}

/** the tiles of a mask (every tile with any grass in it), by their corners on a grid of whole tiles, each with how thick its grass is where it is thickest */
export function tilesOf(mask: GrassMask): Tile[] {
  const out: Tile[] = [];
  const x0 = Math.floor(mask.x0 / GRASS.tile) * GRASS.tile;
  const z0 = Math.floor(mask.z0 / GRASS.tile) * GRASS.tile;
  const x1 = mask.x0 + mask.width / mask.perBlock;
  const z1 = mask.z0 + mask.height / mask.perBlock;
  for (let z = z0; z < z1; z += GRASS.tile) {
    for (let x = x0; x < x1; x += GRASS.tile) {
      const i0 = Math.max(0, Math.floor((x - mask.x0) * mask.perBlock));
      const i1 = Math.min(mask.width, Math.ceil((x + GRASS.tile - mask.x0) * mask.perBlock));
      const j0 = Math.max(0, Math.floor((z - mask.z0) * mask.perBlock));
      const j1 = Math.min(mask.height, Math.ceil((z + GRASS.tile - mask.z0) * mask.perBlock));
      let most = 0;
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) most = Math.max(most, mask.data[j * mask.width + i]);
      if (most > 0) out.push({ x, z, fill: most / 255 });
    }
  }
  return out;
}

/** the most tiles that are near enough to a camera to draw any card: a camera on the ground, between tiles, sees no more (the budget of the grass, budgets.json) */
export function mostTiles(): number {
  const span = Math.ceil(GRASS.reach / GRASS.tile) + 1;
  let most = 0;
  // the camera is tried at points over one tile: the count is the same for every tile of the grid
  for (let a = 0; a <= 4; a++) {
    for (let b = 0; b <= 4; b++) {
      const at: [number, number, number] = [(a / 4) * GRASS.tile, GROUND_TOP, (b / 4) * GRASS.tile];
      let n = 0;
      for (let i = -span; i <= span; i++) for (let j = -span; j <= span; j++) if (tileDistance({ x: i * GRASS.tile, z: j * GRASS.tile }, at) < GRASS.reach) n++;
      most = Math.max(most, n);
    }
  }
  return most;
}

/** the most triangles the grass asks for in a frame: every tile near a camera on the ground drawn with the cards of its distance, at the best quality, none left out as unseen */
export function mostTriangles(): number {
  const span = Math.ceil(GRASS.reach / GRASS.tile) + 1;
  let most = 0;
  for (let a = 0; a <= 4; a++) {
    for (let b = 0; b <= 4; b++) {
      const at: [number, number, number] = [(a / 4) * GRASS.tile, GROUND_TOP, (b / 4) * GRASS.tile];
      let n = 0;
      for (let i = -span; i <= span; i++) for (let j = -span; j <= span; j++) n += cardsFor(tileDistance({ x: i * GRASS.tile, z: j * GRASS.tile }, at), 1) * TRIANGLES_PER_CARD;
      most = Math.max(most, n);
    }
  }
  return most;
}

/* ---------- the picture of a card ---------- */

/** the picture of the cards: this many kinds side by side, each `CARD_W` points wide and `CARD_H` high */
export const CARD_KINDS = 4;
export const CARD_W = 8;
export const CARD_H = 16;
/** the blades on a card, the least and the most of their heights in points, and the points of height a blade goes up before it steps aside */
const BLADES_ON_CARD = 3;
const BLADE_LOW = 9;
const STEP_EVERY = 5;

/** the picture of the tufts of the new look: `CARD_KINDS` kinds side by side, each `TUFT_SIDE` points wide and high */
export const TUFT_SIDE = 32;

/**
 * the picture of the tufts of the new look: rows from the top, four numbers to a point, see-through where no blade is. a kind has three to five blades that fan out of one foot, each
 * broad at its foot and narrowing to its tip, bending outward as it rises; a blade is `dark` at its foot, `base` in its body and `light` at its tip ([r, g, b])
 */
export function tuftPixels(dark: readonly number[], base: readonly number[], light: readonly number[]): Uint8Array {
  const width = TUFT_SIDE * CARD_KINDS;
  const px = new Uint8Array(width * TUFT_SIDE * 4);
  const rng = makeRng(seedOf("grass tufts of the new look"));
  const mix = (a: readonly number[], b: readonly number[], t: number, shade: number): number[] => a.map((v, i) => Math.max(0, Math.min(255, Math.round((v + (b[i] - v) * t) * shade))));
  /** the foot of a blade is this many points wide (half of it), its tip this; a kind keeps a point free at each side, so no kind shows in its neighbour */
  const FOOT_HALF = 3.3;
  const TIP_HALF = 0.5;
  const SIDE_FREE = 1.5;
  for (let k = 0; k < CARD_KINDS; k++) {
    const blades = 3 + (k % 3);
    for (let b = 0; b < blades; b++) {
      // the blades fan from the middle of the card: the outer ones lean out more and are lower
      const fan = blades === 1 ? 0 : (b / (blades - 1)) * 2 - 1;
      const foot = TUFT_SIDE / 2 + fan * TUFT_SIDE * 0.16;
      const tip = TUFT_SIDE / 2 + fan * TUFT_SIDE * 0.4 + (rng() - 0.5) * 3;
      const tall = TUFT_SIDE * (1 - 0.42 * Math.abs(fan) - 0.12 * rng());
      const shade = 0.94 + 0.12 * rng();
      for (let h = 0; h < tall; h++) {
        const t = (h + 0.5) / tall;
        const middle = foot + (tip - foot) * t * t;
        const half = FOOT_HALF + (TIP_HALF - FOOT_HALF) * Math.pow(t, 0.8);
        const colour = t < 0.22 ? mix(dark, base, t / 0.22, shade) : mix(base, light, (t - 0.22) / 0.6, shade);
        const y = TUFT_SIDE - 1 - h;
        for (let x = Math.floor(middle - half); x <= Math.ceil(middle + half); x++) {
          if (Math.abs(x + 0.5 - middle) > half + 0.25 || x + 0.5 < SIDE_FREE || x + 0.5 > TUFT_SIDE - SIDE_FREE) continue;
          const i = (y * width + k * TUFT_SIDE + x) * 4;
          // the side of a blade away from the middle of the tuft is a little lighter: a lit edge
          const lit = (x + 0.5 - middle) * (fan === 0 ? 1 : Math.sign(fan)) > half * 0.35 ? 1.07 : 1;
          px[i] = Math.min(255, Math.round(colour[0] * lit));
          px[i + 1] = Math.min(255, Math.round(colour[1] * lit));
          px[i + 2] = Math.min(255, Math.round(colour[2] * lit));
          px[i + 3] = 255;
        }
      }
    }
  }
  return px;
}

/**
 * the picture of the cards: rows from the top, four numbers to a point, see-through where no blade is. each kind has three blades a point wide that step aside as they rise, a
 * darker foot, a lighter side and a light tip. `foot`, `body`, `light`, `tip` are the colours ([r, g, b]) a blade is painted in
 */
export function cardPixels(foot: readonly number[], body: readonly number[], light: readonly number[], tip: readonly number[]): Uint8Array {
  const width = CARD_W * CARD_KINDS;
  const px = new Uint8Array(width * CARD_H * 4);
  const put = (x: number, y: number, c: readonly number[]) => {
    if (x < 0 || y < 0 || x >= width || y >= CARD_H) return;
    const i = (y * width + x) * 4;
    px[i] = c[0];
    px[i + 1] = c[1];
    px[i + 2] = c[2];
    px[i + 3] = 255;
  };
  const rng = makeRng(seedOf("grass cards"));
  for (let k = 0; k < CARD_KINDS; k++) {
    for (let b = 0; b < BLADES_ON_CARD; b++) {
      // three blades over the width of the card, the middle one the tallest
      const lane = Math.round(((b + 0.5) / BLADES_ON_CARD) * CARD_W - 0.5);
      const tall = b === 1 ? CARD_H - Math.floor(rng() * 3) : BLADE_LOW + Math.floor(rng() * (CARD_H - BLADE_LOW - 2));
      const lean = b === 0 ? -1 : b === 2 ? 1 : rng() < 0.5 ? -1 : 1;
      let x = k * CARD_W + Math.min(CARD_W - 2, Math.max(1, lane));
      for (let h = 0; h < tall; h++) {
        if (h > 0 && h % STEP_EVERY === 0) x = Math.min(k * CARD_W + CARD_W - 1, Math.max(k * CARD_W, x + lean));
        const y = CARD_H - 1 - h;
        const colour = h === tall - 1 ? tip : h < tall / 3 ? foot : h % 2 === 0 ? body : light;
        put(x, y, colour);
        // the lower half of a blade is two points wide: a lit side by the dark one
        if (h < tall / 2) put(x + (lean > 0 ? -1 : 1), y, h < tall / 4 ? foot : body);
      }
    }
  }
  return px;
}
