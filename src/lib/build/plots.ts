/**
 * what the child builds on the plots of sand of the village (28.12.2026: the building is made anew, on the plots of the
 * village; all that is built is seen in the world itself and is there at the next visit). a plot is a box of cells, as wide and as deep as the village lays it and `PLOT_HIGH` cells high; a block
 * is a cell of it and a material. this file is the data alone: the moves (`place`, `remove`) and the text a record keeps (`keep`, `kept`). it knows nothing of the village, of three or of
 * the browser. what is built is kept by the name of the plot, never by where the plot lies (docs/KIDS-SAVE.md, section 11)
 */

/** how many blocks high a plot is built */
export const PLOT_HIGH = 8;

/**
 * the materials a block is made of, each with the one letter it is kept under. the list only grows at its end, and a letter is never given to another material: a record of before reads
 * as it was written. the first four are had without counting (the owner, 28.12.2026)
 */
export const BUILD_MATERIALS = [
  { id: "sand", letter: "s", free: true, bare: false },
  { id: "planks", letter: "p", free: true, bare: false },
  { id: "cobble", letter: "c", free: true, bare: false },
  { id: "turf", letter: "t", free: true, bare: false },
  // step 2: these are earned at the master's board, a crate of blocks for an example solved (`Stock` below). `bare`: a thing nothing is put on (a lantern, a bed of flowers)
  { id: "brick", letter: "b", free: false, bare: false },
  { id: "tile", letter: "r", free: false, bare: false },
  { id: "glass", letter: "g", free: false, bare: false },
  { id: "amber", letter: "a", free: false, bare: false },
  { id: "moonstone", letter: "m", free: false, bare: false },
  { id: "lantern", letter: "l", free: false, bare: true },
  { id: "flowers", letter: "f", free: false, bare: true },
] as const;
export type BuildMaterial = (typeof BUILD_MATERIALS)[number]["id"];
const specOf = (id: BuildMaterial) => BUILD_MATERIALS.find((m) => m.id === id)!;
/** whether a material is had without counting (the first four) */
export const isFree = (id: BuildMaterial): boolean => specOf(id).free;
/** whether nothing can be put on a block of a material */
export const isBare = (id: BuildMaterial): boolean => specOf(id).bare;

/** a plot: the name its blocks are kept under, and how many cells it is across (x) and along (z) */
export type PlotSpec = { readonly name: string; readonly wide: number; readonly deep: number };
/** a cell of a plot: x from its west edge, z from its north edge, y from the sand up, all from 0 */
export type Cell = { readonly x: number; readonly y: number; readonly z: number };
export type Block = Cell & { readonly material: BuildMaterial };
/** what is built, by the name of the plot; a plot with nothing on it has no entry, or an empty one */
export type Built = Readonly<Record<string, readonly Block[]>>;

export const NOTHING_BUILT: Built = {};

const isMaterial = (id: unknown): id is BuildMaterial => BUILD_MATERIALS.some((m) => m.id === id);
const whole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);
const same = (a: Cell, b: Cell): boolean => a.x === b.x && a.y === b.y && a.z === b.z;

/** whether a cell is one of the plot's */
export const inPlot = (plot: PlotSpec, c: Cell): boolean => whole(c.x) && whole(c.y) && whole(c.z) && c.x >= 0 && c.x < plot.wide && c.z >= 0 && c.z < plot.deep && c.y >= 0 && c.y < PLOT_HIGH;

/** the block in a cell, if there is one */
export const blockAt = (blocks: readonly Block[], c: Cell): Block | null => blocks.find((b) => same(b, c)) ?? null;

/** how many blocks stand in the column of a cell: the height the next block of it is put at */
export const columnHigh = (blocks: readonly Block[], x: number, z: number): number => blocks.reduce((n, b) => (b.x === x && b.z === z ? n + 1 : n), 0);

/** the one order the blocks of a plot are kept in (from the sand up, then north to south, then west to east), so plots that say the same give the same text */
const ordered = (blocks: readonly Block[]): Block[] => [...blocks].sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x);

/**
 * a block put on a plot: in a free cell of the plot that is on the sand or on a block, never in the air. the answer is the blocks with it, or null when it cannot be put (the blocks are
 * then as they were)
 */
export function place(plot: PlotSpec, blocks: readonly Block[], block: Block): readonly Block[] | null {
  if (!inPlot(plot, block) || !isMaterial(block.material) || blockAt(blocks, block)) return null;
  const under = block.y > 0 ? blockAt(blocks, { x: block.x, y: block.y - 1, z: block.z }) : null;
  if (block.y > 0 && (!under || isBare(under.material))) return null;
  return ordered([...blocks, { x: block.x, y: block.y, z: block.z, material: block.material }]);
}

/** a block taken off a plot: only one that has nothing on it. the answer is the blocks without it, or null when there is none in the cell or one stands on it */
export function remove(plot: PlotSpec, blocks: readonly Block[], cell: Cell): readonly Block[] | null {
  if (!inPlot(plot, cell) || !blockAt(blocks, cell) || blockAt(blocks, { x: cell.x, y: cell.y + 1, z: cell.z })) return null;
  return blocks.filter((b) => !same(b, cell));
}

/** what is built with a plot's blocks made these; a plot left empty has no entry */
export function withPlot(built: Built, name: string, blocks: readonly Block[]): Built {
  const out: Record<string, readonly Block[]> = {};
  for (const [key, list] of Object.entries(built)) if (key !== name && list.length > 0) out[key] = list;
  if (blocks.length > 0) out[name] = blocks;
  return out;
}

/** how many blocks stand on all the plots */
export const countBuilt = (built: Built): number => Object.values(built).reduce((n, list) => n + list.length, 0);

/* ---------------------------------------------------------------- the text of a record */

/* ---------------------------------------------------------------- the stock of the materials that are earned */

/** how many blocks of each earned material the child has in hand (not standing on a plot). a material with none has no entry; the free ones are never counted */
export type Stock = Readonly<Partial<Record<BuildMaterial, number>>>;
export const NO_STOCK: Stock = {};
/** no more than this of one material is held (the text of a record stays short) */
export const STOCK_MOST = 999;

/** how many blocks of a material are in hand: without end for a free one */
export const inStock = (stock: Stock, id: BuildMaterial): number => (isFree(id) ? Infinity : (stock[id] ?? 0));

/** the stock as it is kept: whole numbers from 1 to `STOCK_MOST` of the earned materials, in the order of the list */
function tidy(stock: Readonly<Record<string, unknown>>): Stock {
  const out: Partial<Record<BuildMaterial, number>> = {};
  for (const { id, free } of BUILD_MATERIALS) {
    const n = stock[id];
    if (!free && whole(n) && n > 0) out[id] = Math.min(n, STOCK_MOST);
  }
  return out;
}

/** the stock with `count` blocks of a material more (a crate from the master, a block taken off a plot with the spade) */
export const gained = (stock: Stock, id: BuildMaterial, count: number): Stock => (isFree(id) || !whole(count) || count <= 0 ? stock : tidy({ ...stock, [id]: (stock[id] ?? 0) + count }));

/** the stock with one block of a material less (it was put on a plot); null when there is none in hand. a free material is never spent */
export function spent(stock: Stock, id: BuildMaterial): Stock | null {
  if (isFree(id)) return stock;
  const have = stock[id] ?? 0;
  return have > 0 ? tidy({ ...stock, [id]: have - 1 }) : null;
}

/** two stocks joined, nothing earned lost: of each material the larger number (docs/KIDS-SAVE.md, section 11) */
export function joinStock(a: Stock, b: Stock): Stock {
  const out: Record<string, number> = {};
  for (const { id } of BUILD_MATERIALS) out[id] = Math.max(a[id] ?? 0, b[id] ?? 0);
  return tidy(out);
}

export const sameStock = (a: Stock, b: Stock): boolean => BUILD_MATERIALS.every(({ id }) => (a[id] ?? 0) === (b[id] ?? 0));

/**
 * the numbers of the form of the text (docs/KIDS-SAVE.md, section 11). form 1 is step 1: the plots with blocks of the four free materials. form 2 is the same with the earned materials
 * in the plots and a stock beside them. a text is written in form 1 whenever it says nothing form 1 cannot say, letter for letter as step 1 wrote it: the record of a child who earned
 * nothing is not changed. a text of a later number is not read
 */
export const BUILD_FIRST = 1;
export const BUILD_VERSION = 2;
/** a block in the text: three digits of base 36 (x, y, z) and the letter of its material */
const DIGITS = 36;
const PER_BLOCK = 4;

const digit = (n: number): string => n.toString(DIGITS);
const letterOf = (material: BuildMaterial): string => BUILD_MATERIALS.find((m) => m.id === material)!.letter;
const materialOf = (letter: string): BuildMaterial | null => BUILD_MATERIALS.find((m) => m.letter === letter)?.id ?? null;

/** the blocks of one plot as a text */
const packed = (blocks: readonly Block[]): string => ordered(blocks).map((b) => digit(b.x) + digit(b.y) + digit(b.z) + letterOf(b.material)).join("");

/**
 * the blocks a text of one plot holds, as the game could have built them: a block that is not read, is outside the plot, is in a cell twice or stands in the air is left out, and the rest
 * is read
 */
function unpacked(plot: PlotSpec, text: string): Block[] {
  const read: Block[] = [];
  for (let n = 0; n + PER_BLOCK <= text.length; n += PER_BLOCK) {
    const [x, y, z] = [0, 1, 2].map((k) => parseInt(text[n + k], DIGITS));
    const material = materialOf(text[n + PER_BLOCK - 1]);
    if (material && inPlot(plot, { x, y, z })) read.push({ x, y, z, material });
  }
  let blocks: readonly Block[] = [];
  for (const block of ordered(read)) blocks = place(plot, blocks, block) ?? blocks;
  return [...blocks];
}

/** what is built as the text a record keeps: the number of the form and, for each plot with a block on it, its blocks. equal plots give equal texts */
export function keep(built: Built, stock: Stock = NO_STOCK): string {
  const plots: Record<string, string> = {};
  for (const name of Object.keys(built).sort()) if (built[name].length > 0) plots[name] = packed(built[name]);
  const held: Record<string, number> = {};
  for (const [id, n] of Object.entries(tidy(stock))) held[letterOf(id as BuildMaterial)] = n;
  const earned = Object.keys(held).length > 0 || Object.values(built).some((list) => list.some((b) => !isFree(b.material)));
  return earned ? JSON.stringify({ version: BUILD_VERSION, plots, stock: held }) : JSON.stringify({ version: BUILD_FIRST, plots });
}

const readable = (text: unknown): boolean => {
  const version = versionOf(text);
  return version === BUILD_FIRST || version === BUILD_VERSION;
};

/** the stock a text of a record holds; a text of form 1 (step 1), one that is no text, or one of a later form holds none. what cannot be read in it is left out. never throws */
export function keptStock(text: unknown): Stock {
  if (versionOf(text) !== BUILD_VERSION) return NO_STOCK;
  const data = (JSON.parse(text as string) as { stock?: unknown }).stock;
  if (typeof data !== "object" || data === null || Array.isArray(data)) return NO_STOCK;
  const out: Record<string, unknown> = {};
  for (const [letter, n] of Object.entries(data)) {
    const id = materialOf(letter);
    if (id) out[id] = n;
  }
  return tidy(out);
}

/** the number of the form a text is of; null when it is no text of plots at all */
export function versionOf(text: unknown): number | null {
  if (typeof text !== "string") return null;
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
    const version = (data as Record<string, unknown>).version;
    return whole(version) ? version : null;
  } catch {
    return null;
  }
}

/**
 * what a text of a record says is built on these plots. a text that is not one, or of another number of form, gives empty plots; a plot the village does not have is left out; inside a
 * plot what cannot be read is left out and the rest is read. never throws
 */
export function kept(text: unknown, plots: readonly PlotSpec[]): Built {
  if (!readable(text)) return NOTHING_BUILT;
  const data = (JSON.parse(text as string) as { plots?: unknown }).plots;
  if (typeof data !== "object" || data === null || Array.isArray(data)) return NOTHING_BUILT;
  const out: Record<string, readonly Block[]> = {};
  for (const plot of plots) {
    const one = (data as Record<string, unknown>)[plot.name];
    if (typeof one !== "string") continue;
    const blocks = unpacked(plot, one);
    if (blocks.length > 0) out[plot.name] = blocks;
  }
  return out;
}
