import type { Item, Param, Picture } from "@/lessons/engine";
import type { MaterialId } from "@/world/materials";

/**
 * the pictures of the trainings of multiplication and division made of rows of blocks, in the build word of the world (docs/KIDS-WORLD.md, section 3): rows one behind another,
 * the nearest at the front, put in bands (the rows the child knows, and the rows put to them), a heap the blocks are shared from, the places of the rows of a sharing.
 *
 * the count of a picture (the owner, 23.12.2026): each band is counted on its own. a band that comes in grows row by row, and the last block of each of its rows gets how many
 * blocks the band holds then (7, 14, 21 for rows of 7): the count of a band never runs on into the next one, and nothing else of the picture is numbered.
 */

export const STONE: MaterialId = "stone";
export const WOOD: MaterialId = "planks";
/** the blocks to be taken away (the tenth block of a row of nines) and the blocks over the smaller number (a comparison) */
export const BRICK: MaterialId = "brick";
/** the plate that marks the place of a row before any block lies in it */
const PLACE: MaterialId = "pathTile";

/** the height of the middle of a block of the first layer, and of a plate on the ground */
const LAYER = 1;
const PLATE = 0.55;
/** the z of the nearest row, and how far one row is from the next one of its band and from the first row of the next band */
const FRONT_Z = 4;
// a strip of grass half a block wide between two rows, so that the rows seen from the front are told apart; a wider one between two bands
const ROW_STEP = 1.5;
const BAND_STEP = 2.5;
/** the x of the first block of a row that starts at the left (a row whose length is not to be read off the picture) */
const LEFT_X = -2.5;

/** the heap the blocks of a division are taken from: so many blocks across, so many deep, in layers; its nearest row behind the farthest row there may be (nine rows) */
const HEAP_ACROSS = 8;
const HEAP_DEEP = 3;
const HEAP_FRONT_Z = -10.5;

type Params = { [key: string]: Param };
const thing = (word: string, params: Params, shown: readonly string[]): Item => ({ word, params, shown });

/**
 * a band of rows: `rows` rows of `perRow` blocks of `material`, every second row of `alternate` when it is given (two rows side by side differ by the look of their blocks);
 * `tail` the material of the last block of each row when it is another (the tenth block of a row of nines, to be taken away); `left` the rows start at the left and not round
 * the middle; `joined` the band goes on from the one before it at the step of a row, as one band drawn in two parts (its last row apart from the others for the count)
 */
export type Band = {
  readonly rows: number;
  readonly perRow: number;
  readonly material: MaterialId;
  readonly alternate?: MaterialId;
  readonly tail?: MaterialId;
  readonly left?: boolean;
  readonly joined?: boolean;
};

/** how a band is drawn: standing; coming in row by row with its count; or left out of the picture (its place kept) */
export type Look = "stand" | "grow" | "none";

/** a band as drawn: the band, how it is drawn, and the numbers of the task a child can count from it */
export type Drawn = { readonly band: Band; readonly look: Look; readonly shown: readonly string[] };

/**
 * the z of every row of the bands, the first row of the first band farthest, the last row of the last band at the front; `fromFront`, the first row at the front and the others
 * behind it, so that where a row stands tells nothing of how many rows there will be (the rows of a grouping are the answer)
 */
function rowZ(bands: readonly Band[], fromFront = false): number[][] {
  if (fromFront) {
    let z = FRONT_Z + ROW_STEP;
    return bands.map((band, b) => {
      if (b > 0 && !band.joined) z -= BAND_STEP - ROW_STEP;
      return Array.from({ length: band.rows }, () => (z -= ROW_STEP));
    });
  }
  const out: number[][] = [];
  let z = FRONT_Z;
  for (let b = bands.length - 1; b >= 0; b--) {
    const rows: number[] = [];
    for (let r = bands[b].rows - 1; r >= 0; r--) {
      rows.unshift(z);
      z -= ROW_STEP;
    }
    out.unshift(rows);
    if (!bands[b].joined) z += ROW_STEP - BAND_STEP;
  }
  return out;
}

/** the x of the first block of a row of `perRow`: round the middle, or at the left */
const firstX = (band: Band): number => (band.left ? LEFT_X : -Math.floor(band.perRow / 2));

/**
 * how far a band that comes in counted stands from where it stands still: too little to be seen, enough to be another place to the world. the world numbers only blocks new
 * to the scene, so rows that stood before the hint come in again, row by row with their count, and do not just stay unnumbered
 */
const COUNTED_SHIFT = 0.001;

/** the blocks of a band, row by row from the farthest, each row from the left */
function partsOf(band: Band, zs: readonly number[], shift = 0): Params[] {
  const x0 = firstX(band);
  return zs.flatMap((z, row) => {
    const material = band.alternate && row % 2 === 1 ? band.alternate : band.material;
    return Array.from({ length: band.perRow }, (_, i) => ({ kind: "block", material: band.tail && i === band.perRow - 1 ? band.tail : material, at: [x0 + i, LAYER, z + shift] }) as Params);
  });
}

/**
 * a band drawn so that it can be counted to its last row and no further: its rows but the last come in with their count, and the last row stands apart from them by no more
 * than a row, uncounted (the child adds it); a band of one row stands uncounted
 */
export function countedButLast(band: Band, shown: readonly string[]): Drawn[] {
  if (band.rows === 1) return [{ band, look: "stand", shown }];
  // the last row keeps the material it has in the whole band
  const lastMaterial = band.alternate && (band.rows - 1) % 2 === 1 ? band.alternate : band.material;
  return [
    { band: { ...band, rows: band.rows - 1 }, look: "grow", shown: [] },
    { band: { ...band, rows: 1, material: lastMaterial, alternate: undefined, joined: true }, look: "stand", shown },
  ];
}

/** the bands of rows of a picture, each its own build word: one that comes in grows row by row with the count of its own rows. `fromFront`: see `rowZ` */
export function bands(drawn: readonly Drawn[], fromFront = false): Item[] {
  const zs = rowZ(
    drawn.map((d) => d.band),
    fromFront,
  );
  return drawn.flatMap(({ band, look, shown }, i) => {
    if (look === "none") return [];
    const growing = look === "grow";
    const parts = partsOf(band, zs[i], growing ? COUNTED_SHIFT : 0);
    return [thing("build", { parts, placed: growing ? 0 : parts.length, building: growing ? parts.length : 0, ...(growing ? { rowSize: band.perRow, rowTotals: true } : {}) }, shown)];
  });
}

/**
 * the blocks of a sharing into `rows` rows, laid one in each row in turn, round after round, `rounds` rounds of them laid: the rows start at the left, as their length is the
 * answer. the blocks of `standing` rounds stand; the others come in, one to each row in turn, and the last block of each round gets how many blocks are laid then (3, 6, 9)
 */
export function shared(rows: number, rounds: number, standing: number, shown: readonly string[]): Item {
  const zs = rowZ([{ rows, perRow: 1, material: STONE }])[0];
  const parts: Params[] = [];
  for (let round = 0; round < rounds; round++) for (let row = 0; row < rows; row++) parts.push({ kind: "block", material: row % 2 === 0 ? STONE : WOOD, at: [LEFT_X + round, LAYER, zs[row]] });
  const placed = Math.min(standing, rounds) * rows;
  return thing("build", { parts, placed, building: parts.length - placed, ...(placed < parts.length ? { rowSize: rows, rowTotals: true } : {}) }, shown);
}

/** the plates that mark where each of `rows` rows of a sharing will lie, at the left of the row */
export function rowPlaces(rows: number): Item {
  const zs = rowZ([{ rows, perRow: 1, material: STONE }])[0];
  const parts = zs.map((z) => ({ kind: "slab", material: PLACE, at: [LEFT_X - 1.25, PLATE, z] }) as Params);
  return thing("build", { parts, placed: parts.length, building: 0 }, ["d"]);
}

/** the heap of `count` blocks the blocks of a division are taken from, behind the rows: layer on layer, the top taken first */
export function heap(count: number, shown: readonly string[]): Item {
  const perLayer = HEAP_ACROSS * HEAP_DEEP;
  const parts = Array.from({ length: count }, (_, i) => {
    const layer = Math.floor(i / perLayer);
    const inLayer = i % perLayer;
    return { kind: "block", material: STONE, at: [-HEAP_ACROSS / 2 + (inLayer % HEAP_ACROSS), LAYER + layer, HEAP_FRONT_Z - Math.floor(inLayer / HEAP_ACROSS)] } as Params;
  });
  return thing("build", { parts, placed: parts.length, building: 0 }, shown);
}

/** the chest every block lies in at the level of numbers: it shows nothing of what it holds */
export const chest: Item = thing("chest", { at: [0, 2] }, []);

/** the picture of the end of a training: the rows of its last example standing, and flowers behind them */
export const endOf = (rows: number, perRow: number): Picture => [
  ...bands([{ band: { rows, perRow, material: STONE }, look: "stand", shown: ["r", "c", "p"] }]),
  thing("decor", { flowers: [-6, -4, -2, 0, 2, 4, 6].map((x, i) => [x, FRONT_Z - rows * ROW_STEP - 1.5, i % 3]), standing: true }, []),
];
