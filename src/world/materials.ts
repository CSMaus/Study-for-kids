import * as P from "./palette";
import { channels, type Rgb } from "./palette";
import { makeRng, seedOf } from "./rng";
import { waterFrame } from "./water";

/**
 * the materials of the world and their textures: 16 by 16 pixels, drawn here in code, no picture from outside.
 * a texture is a list of pixels, row 0 on top, four numbers each (red, green, blue, alpha). every face has a dark
 * one-pixel border, so blocks of one material side by side read one by one. the grass of the ground has no border at
 * all, so a field does not flicker or fold into a grid far off; the top of a block of grass has one.
 */

export const TILE = 16;
export type Pixels = Uint8Array;

export const MATERIALS = ["grass", "earth", "stone", "planks", "log", "leaves", "roofPink", "roofBlue", "door", "window", "slab", "lid", "chest", "plaster", "doorLeaf", "pathTile", "brick", "flowerBox", "porch", "blossom", "sand", "squareTile", "water", "charred", "amber", "moonstone"] as const;
/** the one material that is seen through: water, a block of it as a game of blocks has it, with no border (its picture moves, src/world/water.ts) */
export const SEE_THROUGH: readonly MaterialId[] = ["water"];
export type MaterialId = (typeof MATERIALS)[number];
export type Face = "top" | "side" | "bottom";

/** how dark the border of a face is: 0 none, 1 black */
export const BORDER_STRENGTH: Record<string, number> = {
  "grass.top": 0,
  "grass.cap": 0.45,
  "grass.side": 0.3,
  earth: 0.55,
  stone: 0.65,
  planks: 0.6,
  "log.top": 0.5,
  "log.side": 0.5,
  leaves: 0.4,
  roofPink: 0.6,
  roofBlue: 0.6,
  door: 0.7,
  window: 0.8,
  slab: 0.85,
  lid: 0.6,
  chest: 0.8,
  plaster: 0.5,
  doorLeaf: 0.75,
  pathTile: 0.65,
  brick: 0.6,
  flowerBox: 0.7,
  "flowerBox.top": 0.6,
  porch: 0.65,
  blossom: 0.3,
  sand: 0.35,
  squareTile: 0.55,
  charred: 0.6,
  amber: 0.6,
  moonstone: 0.55,
};

const OPAQUE = 255;

function blank(): Pixels {
  return new Uint8Array(TILE * TILE * 4);
}

/** puts a colour on a pixel, mixed with what is there by `alpha`; a pixel outside the tile is left alone */
function put(px: Pixels, x: number, y: number, colour: Rgb, alpha = 1): void {
  if (x < 0 || y < 0 || x >= TILE || y >= TILE) return;
  const i = (y * TILE + x) * 4;
  for (let c = 0; c < 3; c++) px[i + c] = Math.round(px[i + c] * (1 - alpha) + colour[c] * alpha);
  px[i + 3] = OPAQUE;
}

function rect(px: Pixels, x: number, y: number, w: number, h: number, colour: Rgb, alpha = 1): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(px, x + i, y + j, colour, alpha);
}

/** several marks of one colour: [x, y, width, height] each, width and height one when left out */
function marks(px: Pixels, colour: Rgb, list: readonly (readonly [number, number, number?, number?])[], alpha = 1): void {
  for (const [x, y, w = 1, h = 1] of list) rect(px, x, y, w, h, colour, alpha);
}

function flat(colour: Rgb): Pixels {
  const px = blank();
  rect(px, 0, 0, TILE, TILE, colour);
  return px;
}

const clamp = (v: number): number => Math.max(0, Math.min(255, v));

/** a flat colour with a little change in lightness from pixel to pixel, the same for the same name */
function speckled(colour: Rgb, vary: number, name: string): Pixels {
  const rng = makeRng(seedOf(name));
  const px = blank();
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const d = (rng() - 0.5) * vary;
      put(px, x, y, [clamp(colour[0] + d), clamp(colour[1] + d), clamp(colour[2] + d)]);
    }
  }
  return px;
}

/** the dark ring around the face */
function border(px: Pixels, strength: number): void {
  const dark = channels(P.BORDER);
  rect(px, 0, 0, TILE, 1, dark, strength);
  rect(px, 0, TILE - 1, TILE, 1, dark, strength);
  rect(px, 0, 1, 1, TILE - 2, dark, strength);
  rect(px, TILE - 1, 1, 1, TILE - 2, dark, strength);
}

const c = channels;

function earth(): Pixels {
  const px = speckled(c(P.EARTH), 10, "earth");
  marks(px, c(P.EARTH_DARK), [[3, 4, 2], [10, 6], [6, 9, 2], [12, 11], [2, 12], [8, 13]], 0.85);
  marks(px, c(P.EARTH_LIGHT), [[5, 6], [11, 9], [4, 11], [13, 5]], 0.9);
  border(px, BORDER_STRENGTH.earth);
  return px;
}

/** the tufts of the grass of the ground: one in each square of four by four points, moved about in it, so the grain is even and no one mark stands out to repeat block by block */
const TUFT_CELL = 4;
/** a tuft keeps this far from the edge of the tile: the edge stays the one green of the lawn, so the field is no grid far off */
const TUFT_EDGE = 1;

function grassTop(): Pixels {
  // an even soft green with a fine grain of small tufts: a dark stroke of two points with a light point at its top, leaning one way or the other. no flower and no single mark,
  // which a block repeats in a grid, no noise and no border at all: a border here folds the field into a grid far off (the owner, 23.12.2026: the old grass was ugly)
  const px = flat(c(P.GRASS));
  const rng = makeRng(seedOf("grass.top"));
  for (let cy = 0; cy < TILE; cy += TUFT_CELL) {
    for (let cx = 0; cx < TILE; cx += TUFT_CELL) {
      const x = Math.min(TILE - 1 - TUFT_EDGE - 1, Math.max(TUFT_EDGE + 1, cx + Math.floor(rng() * TUFT_CELL)));
      const y = Math.min(TILE - 1 - TUFT_EDGE - 1, Math.max(TUFT_EDGE + 1, cy + Math.floor(rng() * TUFT_CELL)));
      const lean = rng() < 0.5 ? -1 : 1;
      put(px, x, y, c(P.GRASS_TUFT));
      put(px, x, y - 1, c(P.GRASS_TUFT));
      put(px, x + lean, y - 1, c(P.GRASS_TUFT_LIGHT));
    }
  }
  return px;
}

function grassCap(): Pixels {
  // the top of a block of grass: one solid green with a few blades, and a border, so the block is one block
  const px = flat(c(P.GRASS_CAP));
  marks(px, c(P.GRASS), [[3, 3, 1, 2], [9, 5, 1, 2], [12, 10, 1, 2], [5, 11, 1, 2]], 0.9);
  border(px, BORDER_STRENGTH["grass.cap"]);
  return px;
}

function grassSide(): Pixels {
  const px = speckled(c(P.EARTH), 10, "grass.side");
  marks(px, c(P.EARTH_DARK), [[3, 8, 2], [10, 10], [6, 12, 2]], 0.85);
  rect(px, 0, 0, TILE, 4, c(P.GRASS));
  marks(px, c(P.GRASS), [[1, 4], [4, 4, 2], [9, 4], [12, 4, 2], [5, 5], [13, 5]]);
  rect(px, 0, 3, TILE, 1, c(P.LEAVES), 0.5);
  border(px, BORDER_STRENGTH["grass.side"]);
  return px;
}

function stone(): Pixels {
  // big light cobbles with dark seams: three courses, joints between them
  const px = speckled(c(P.STONE), 6, "stone");
  marks(px, c(P.STONE_SEAM), [[0, 5, 16, 1], [0, 10, 16, 1], [6, 0, 1, 5], [12, 0, 1, 5], [3, 6, 1, 4], [9, 6, 1, 4], [6, 11, 1, 5], [13, 11, 1, 5]], 0.95);
  marks(px, c(P.STONE_LIGHT), [[1, 1, 4], [7, 1, 4], [13, 1, 2], [1, 6, 2], [4, 6, 4], [10, 6, 5], [1, 11, 4], [7, 11, 5], [14, 11]], 0.95);
  marks(px, c(P.STONE_SEAM), [[2, 3], [9, 3], [5, 8], [12, 8], [3, 13], [10, 13]], 0.5);
  border(px, BORDER_STRENGTH.stone);
  return px;
}

function planks(): Pixels {
  // four long boards, one above another, with grain lines along them and a joint here and there
  const px = speckled(c(P.PLANKS), 6, "planks");
  marks(px, c(P.PLANKS_SEAM), [[0, 3, 16, 1], [0, 7, 16, 1], [0, 11, 16, 1], [9, 4, 1, 3], [4, 8, 1, 3], [12, 12, 1, 3]], 0.9);
  marks(px, c(P.PLANKS_LIGHT), [[1, 1, 6], [9, 2, 5], [2, 5, 5], [8, 6, 6], [1, 9, 6], [9, 10, 5], [2, 13, 6], [10, 14, 4]], 0.85);
  marks(px, c(P.PLANKS_SEAM), [[1, 2], [14, 6], [2, 10], [13, 14]], 0.7);
  border(px, BORDER_STRENGTH.planks);
  return px;
}

function logSide(): Pixels {
  const px = speckled(c(P.LOG), 14, "log.side");
  marks(px, c(P.LOG_DARK), [[3, 0, 1, 16], [7, 0, 1, 16], [11, 0, 1, 16]], 0.75);
  marks(px, c(P.LOG_LIGHT), [[5, 2, 1, 4], [9, 8, 1, 5], [13, 3, 1, 3]], 0.8);
  border(px, BORDER_STRENGTH["log.side"]);
  return px;
}

function logTop(): Pixels {
  // the cut end: rings round the middle
  const px = flat(c(P.LOG_LIGHT));
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const ring = Math.floor(Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)));
      if (ring % 2 === 1) put(px, x, y, c(P.LOG), 0.9);
    }
  }
  rect(px, 7, 7, 2, 2, c(P.LOG_DARK), 0.8);
  border(px, BORDER_STRENGTH["log.top"]);
  return px;
}

/** one pattern of leaves in any colour: `name` is the texture id, which also seeds the speckle */
function foliage(base: number, light: number, dark: number, name: string): Pixels {
  const px = speckled(c(base), 16, "leaves");
  marks(px, c(light), [[2, 2, 2], [9, 3], [5, 7, 2], [12, 9], [3, 12], [10, 13, 2]], 0.9);
  marks(px, c(dark), [[6, 3], [12, 5], [2, 8], [8, 10], [13, 13], [5, 14]], 0.9);
  border(px, BORDER_STRENGTH[name]);
  return px;
}

const leaves = (): Pixels => foliage(P.LEAVES, P.LEAVES_LIGHT, P.LEAVES_DARK, "leaves");
const blossom = (): Pixels => foliage(P.BLOSSOM, P.BLOSSOM_LIGHT, P.BLOSSOM_DARK, "blossom");

/** the height, in pixels, of the scalloped edge of a shingle at each of eight pixels across */
const SCALLOP = [0, 1, 2, 3, 3, 2, 1, 0];

function roof(colour: number, name: string): Pixels {
  // shingles in rows of four pixels, each row with a rounded lower edge, the rows shifted against one another
  const px = speckled(c(colour), 8, name);
  for (let row = 0; row < 4; row++) {
    const shift = row % 2 === 0 ? 0 : 4;
    for (let x = 0; x < TILE; x++) {
      const down = SCALLOP[(x + shift) % SCALLOP.length];
      put(px, x, row * 4 + down, c(P.ROOF_SEAM), 0.75);
      if (down < 2) put(px, x, row * 4 + down + 1, c(P.ROOF_SEAM), 0.25);
    }
    marks(px, c(P.ROOF_LIGHT), [[(shift + 1) % TILE, row * 4, 2], [(shift + 9) % TILE, row * 4, 2]], 0.35);
  }
  border(px, BORDER_STRENGTH[name]);
  return px;
}

function door(): Pixels {
  const px = speckled(c(P.DOOR), 6, "door");
  marks(px, c(P.DOOR_DARK), [[3, 2, 10, 1], [3, 13, 10, 1], [3, 2, 1, 12], [12, 2, 1, 12], [7, 2, 1, 12]], 0.9);
  marks(px, c(P.GOLD), [[10, 8, 1, 2]]);
  border(px, BORDER_STRENGTH.door);
  return px;
}

function windowPane(): Pixels {
  const px = speckled(c(P.GLASS), 3, "window");
  marks(px, c(P.SLAB_FRAME), [[7, 0, 2, 16], [0, 7, 16, 2], [1, 1, 14, 1], [1, 14, 14, 1], [1, 1, 1, 14], [14, 1, 1, 14]], 0.9);
  border(px, BORDER_STRENGTH.window);
  return px;
}

function slab(): Pixels {
  const px = speckled(c(P.SLAB), 4, "slab");
  marks(px, c(P.SLAB_FRAME), [[1, 1, 14, 1], [1, 14, 14, 1], [1, 1, 1, 14], [14, 1, 1, 14]], 0.6);
  border(px, BORDER_STRENGTH.slab);
  return px;
}

function lid(): Pixels {
  // one solid colour: nothing on it to count by
  const px = flat(c(P.LID));
  border(px, BORDER_STRENGTH.lid);
  return px;
}

function chest(): Pixels {
  const px = speckled(c(P.CHEST), 8, "chest");
  marks(px, c(P.CHEST_DARK), [[0, 6, 16, 2], [4, 0, 1, 16], [11, 0, 1, 16]], 0.9);
  marks(px, c(P.GOLD), [[7, 5, 2, 4]]);
  border(px, BORDER_STRENGTH.chest);
  return px;
}

function plaster(): Pixels {
  // warm off-white, soft patches of shade, a few thin dark cracks and small dots
  const px = speckled(c(P.PLASTER), 8, "plaster");
  marks(px, c(P.PLASTER_SHADE), [[2, 2, 4, 3], [9, 1, 3, 2], [11, 7, 3, 4], [3, 9, 4, 3], [7, 12, 3, 2]], 0.6);
  marks(px, c(P.PLASTER_DARK), [[4, 3], [5, 4], [5, 5], [6, 6], [10, 9], [10, 10], [11, 11], [11, 12], [2, 11], [3, 12]], 0.8);
  marks(px, c(P.PLASTER_DARK), [[8, 3], [13, 4], [1, 6], [7, 8], [13, 14], [6, 13]], 0.5);
  border(px, BORDER_STRENGTH.plaster);
  return px;
}

function doorLeaf(): Pixels {
  // drawn on a box twice as tall as wide, so the picture is stretched: vertical boards, a dark frame, two panels, a gold handle
  const px = speckled(c(P.DOOR_LEAF), 6, "doorLeaf");
  marks(px, c(P.DOOR_LEAF_LIGHT), [[2, 2, 1, 12], [6, 2, 1, 12], [9, 2, 1, 12], [13, 2, 1, 12]], 0.6);
  marks(px, c(P.DOOR_LEAF_DARK), [[4, 2, 1, 12], [11, 2, 1, 12]], 0.45);
  marks(px, c(P.DOOR_LEAF_DARK), [[1, 1, 14, 2], [1, 13, 14, 1], [1, 1, 2, 13], [13, 1, 2, 13]], 0.9);
  marks(px, c(P.DOOR_LEAF_DARK), [[4, 3, 8, 1], [4, 7, 8, 1], [4, 3, 1, 5], [11, 3, 1, 5], [4, 9, 8, 1], [4, 12, 8, 1], [4, 9, 1, 4], [11, 9, 1, 4]], 0.95);
  rect(px, 5, 4, 6, 3, c(P.DOOR_LEAF_LIGHT), 0.5);
  marks(px, c(P.GOLD), [[11, 8, 2, 1]]);
  border(px, BORDER_STRENGTH.doorLeaf);
  return px;
}

function pathTile(): Pixels {
  // one flat slab cut in four square paving stones, dark joints between, a chip or two
  const px = speckled(c(P.PATH_TILE), 5, "pathTile");
  marks(px, c(P.PATH_TILE_LIGHT), [[2, 2, 4, 1], [9, 2, 4, 1], [2, 9, 4, 1], [9, 9, 4, 1]], 0.8);
  marks(px, c(P.PATH_TILE_JOINT), [[7, 1, 2, 14], [1, 7, 14, 2]], 0.95);
  marks(px, c(P.PATH_TILE_JOINT), [[4, 4], [5, 4], [12, 11], [11, 12], [3, 12]], 0.6);
  border(px, BORDER_STRENGTH.pathTile);
  return px;
}

function brick(): Pixels {
  // courses four pixels high, bricks eight across, every second course shifted by half a brick, light mortar between
  const px = speckled(c(P.BRICK), 10, "brick");
  marks(px, c(P.BRICK_DARK), [[2, 1, 3], [10, 2], [1, 6, 2], [11, 5, 3], [5, 10, 2], [12, 9], [2, 13, 2], [9, 14, 2]], 0.6);
  for (let row = 0; row < 4; row++) {
    if (row > 0) rect(px, 0, row * 4, TILE, 1, c(P.BRICK_MORTAR), 0.95);
    const joints = row % 2 === 0 ? [7] : [3, 11];
    for (const x of joints) rect(px, x, row * 4 + 1, 1, 3, c(P.BRICK_MORTAR), 0.95);
  }
  border(px, BORDER_STRENGTH.brick);
  return px;
}

function flowerBox(): Pixels {
  // the side of a low window box: a light rim along the top, two upright slats below
  const px = speckled(c(P.FLOWER_BOX), 6, "flowerBox");
  marks(px, c(P.FLOWER_BOX_LIGHT), [[1, 1, 14, 2]], 0.9);
  marks(px, c(P.FLOWER_BOX_DARK), [[1, 3, 14, 1], [5, 4, 1, 11], [10, 4, 1, 11]], 0.9);
  marks(px, c(P.FLOWER_BOX_LIGHT), [[2, 6, 1, 4], [7, 8, 1, 5], [12, 5, 1, 4]], 0.6);
  border(px, BORDER_STRENGTH.flowerBox);
  return px;
}

function flowerBoxTop(): Pixels {
  // seen from above: green leaves, a few pink flowers with a yellow heart
  const px = speckled(c(P.FLOWER_SOIL), 10, "flowerBox.top");
  marks(px, c(P.FLOWER_LEAF), [[2, 8, 2], [6, 2, 2], [12, 7, 2], [5, 12, 3], [10, 12, 2], [13, 2]], 0.9);
  for (const [x, y] of [[4, 4], [11, 4], [7, 9], [12, 11]]) {
    marks(px, c(P.PINK), [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]);
    marks(px, c(P.PINK_DEEP), [[x - 1, y - 1], [x + 1, y + 1]], 0.8);
    marks(px, c(P.YELLOW), [[x, y]]);
  }
  border(px, BORDER_STRENGTH["flowerBox.top"]);
  return px;
}

function porch(): Pixels {
  // the low step: flat warm grey, two long grooves along the tread, a few chips
  const px = speckled(c(P.PORCH), 5, "porch");
  marks(px, c(P.PORCH_DARK), [[1, 4, 14, 1], [1, 12, 14, 1]], 0.85);
  marks(px, c(P.PORCH_LIGHT), [[1, 5, 14, 1], [1, 13, 14, 1], [1, 1, 14, 1]], 0.7);
  marks(px, c(P.PORCH_DARK), [[3, 2], [11, 3, 2], [6, 8], [13, 8], [4, 13, 2], [10, 14]], 0.6);
  border(px, BORDER_STRENGTH.porch);
  return px;
}

function sand(): Pixels {
  // the sand of a sandbox: fine grains, a few darker ones in pairs and a few light ones alone, and a faint border, so a bed of sand reads block by block and is still one bed
  const px = speckled(c(P.SAND), 8, "sand");
  marks(px, c(P.SAND_DARK), [[2, 3], [3, 3], [9, 2], [13, 6], [14, 6], [5, 8], [10, 10], [11, 10], [3, 12], [7, 13], [12, 13]], 0.6);
  marks(px, c(P.SAND_LIGHT), [[6, 4], [11, 5], [3, 7], [8, 9], [13, 11], [5, 13]], 0.9);
  border(px, BORDER_STRENGTH.sand);
  return px;
}

function squareTile(): Pixels {
  // the paving of the square: four big slabs of sandstone, light and dark as a chequer, each with a light edge at its top and left and a chip or two, dark joints between
  const px = speckled(c(P.SQUARE_TILE), 6, "squareTile");
  rect(px, 8, 1, 7, 7, c(P.SQUARE_TILE_DARK), 0.85);
  rect(px, 1, 8, 7, 7, c(P.SQUARE_TILE_DARK), 0.85);
  marks(px, c(P.SQUARE_TILE_LIGHT), [[1, 1, 6, 1], [1, 2, 1, 5], [9, 9, 6, 1], [9, 10, 1, 5]], 0.8);
  marks(px, c(P.SQUARE_TILE_JOINT), [[7, 1, 1, 14], [1, 7, 14, 1]], 0.9);
  marks(px, c(P.SQUARE_TILE_JOINT), [[4, 4], [12, 3], [5, 12], [11, 12, 2]], 0.45);
  border(px, BORDER_STRENGTH.squareTile);
  return px;
}

function charred(): Pixels {
  // a block the dragon's fire scorched: coal black with a fine grain, cracks darker still across it, grey ash along the top and in patches, and a few embers glowing in the cracks
  const px = speckled(c(P.CHARRED), 14, "charred");
  marks(px, c(P.CHARRED_CRACK), [[2, 3, 5, 1], [6, 4, 1, 3], [7, 7, 4, 1], [10, 8, 1, 4], [3, 10, 1, 4], [4, 13, 4, 1], [12, 2, 1, 3], [13, 5, 2, 1]], 0.95);
  marks(px, c(P.CHARRED_ASH), [[1, 1, 6, 1], [9, 1, 5, 1], [11, 11, 3, 2], [1, 6, 2, 2], [8, 13, 2, 1]], 0.6);
  marks(px, c(P.CHARRED_EMBER), [[6, 5], [8, 7], [10, 10], [3, 12], [13, 5]], 0.9);
  border(px, BORDER_STRENGTH.charred);
  return px;
}

function amber(): Pixels {
  // a block of sun amber the child builds with (src/lib/build/shapes.ts): thick honey, deep toward the foot and at one side, a light heart in the middle, a facet of light along the
  // top and the left as a cut stone has, a few sparks of the light inside it
  const px = speckled(c(P.BLOCK_AMBER), 12, "amber");
  marks(px, c(P.BLOCK_AMBER_DEEP), [[1, 12, 14, 3], [11, 4, 4, 8], [2, 9, 3, 2], [8, 11, 3, 1]], 0.5);
  marks(px, c(P.BLOCK_AMBER_LIGHT), [[4, 4, 6, 5], [5, 3, 4, 1], [5, 9, 4, 1]], 0.55);
  marks(px, c(P.BLOCK_AMBER_LIGHT), [[1, 1, 14, 1], [1, 2, 1, 10]], 0.8);
  marks(px, c(P.BLOCK_AMBER_GLOW), [[6, 5, 2, 2], [2, 2], [10, 3], [4, 10], [12, 12]], 0.9);
  marks(px, c(P.BLOCK_AMBER_DEEP), [[9, 7], [6, 12], [12, 6]], 0.8);
  border(px, BORDER_STRENGTH.amber);
  return px;
}

function moonstone(): Pixels {
  // a block of moonstone the child builds with: warm pearl, a grey lilac shade at its foot and in soft clouds, one band of blue sheen across it from corner to corner, silver along
  // the top and the left
  const px = speckled(c(P.BLOCK_MOON), 6, "moonstone");
  marks(px, c(P.BLOCK_MOON_DEEP), [[1, 12, 14, 3], [10, 2, 4, 3], [2, 8, 3, 3], [12, 9, 3, 2]], 0.55);
  for (let n = 0; n < TILE; n++) {
    put(px, n, TILE - 1 - n, c(P.BLOCK_MOON_NIGHT), 0.55);
    put(px, n + 1, TILE - 1 - n, c(P.BLOCK_MOON_NIGHT), 0.3);
    put(px, n - 1, TILE - 1 - n, c(P.BLOCK_MOON_GLOW), 0.25);
  }
  marks(px, c(P.BLOCK_MOON_SILVER), [[1, 1, 14, 1], [1, 2, 1, 9], [5, 5, 2, 1], [9, 10, 2, 1]], 0.95);
  border(px, BORDER_STRENGTH.moonstone);
  return px;
}

const PAINTERS: Record<string, () => Pixels> = {
  amber,
  moonstone,
  "grass.top": grassTop,
  "grass.cap": grassCap,
  "grass.side": grassSide,
  earth,
  stone,
  planks,
  "log.top": logTop,
  "log.side": logSide,
  leaves,
  roofPink: () => roof(P.ROOF_PINK, "roofPink"),
  roofBlue: () => roof(P.ROOF_BLUE, "roofBlue"),
  door,
  window: windowPane,
  slab,
  lid,
  chest,
  plaster,
  doorLeaf,
  pathTile,
  brick,
  flowerBox,
  "flowerBox.top": flowerBoxTop,
  porch,
  blossom,
  sand,
  squareTile,
  charred,
  // the first picture of the shimmer: the view paints the others over it as the time goes (view.ts)
  water: () => waterFrame(0),
};

/** the names of every texture the world draws */
export const TEXTURE_IDS = Object.keys(PAINTERS);

/** the texture of each face of a block of a material, top, side and bottom */
export function faceTextures(material: MaterialId): Record<Face, string> {
  if (material === "grass") return { top: "grass.cap", side: "grass.side", bottom: "earth" };
  if (material === "log") return { top: "log.top", side: "log.side", bottom: "log.top" };
  if (material === "flowerBox") return { top: "flowerBox.top", side: "flowerBox", bottom: "flowerBox" };
  return { top: material, side: material, bottom: material };
}

/** draws a texture; the same name always gives the same pixels */
export function paint(id: string): Pixels {
  const painter = PAINTERS[id];
  if (!painter) throw new Error(`no texture named ${id}`);
  return painter();
}

/** how light a pixel is, 0 to 255 */
export function luma(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}
