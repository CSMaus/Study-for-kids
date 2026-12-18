import type { MaterialId } from "@/world/materials";
import type { Highlight, Picture, Tap } from "@/world/vocabulary";

/**
 * the sandbox (docs/story-pack-k1/41-village.md, section 4): a supply of blocks to build a wall from, and twelve seeds
 * to plant a bed with. this is the rules of it as plain functions on a plain state: what a touch does, what the lines over
 * the picture say, which ready walls there are. a function that cannot do what it was asked (no blocks left, the cell is
 * taken) gives the same state back, so a page can tell by comparing.
 */

/** the sizes of the supply a child may choose, and the one the sandbox opens with */
export const SUPPLIES = [7, 12, 16, 18, 20, 24] as const;
export const DEFAULT_SUPPLY = 16;
export const SEEDS = 12;

/** the materials of a block: stone, planks, earth */
export const SANDBOX_MATERIALS = ["stone", "planks", "earth"] as const satisfies readonly MaterialId[];
export type SandboxMaterial = (typeof SANDBOX_MATERIALS)[number];

export type Mode = "build" | "break" | "plant";
export const MODES: readonly Mode[] = ["build", "break", "plant"];

/** the room a child builds in: the layers of height, and the cells to each side of the middle */
export const LOWEST = 1;
export const HIGHEST = 8;
export const REACH_X = 12;
export const REACH_Z = 8;

/** a cell of a block: x, the layer (1 is the first, on the ground) and z */
export type Cell = readonly [number, number, number];
export type Spot = readonly [number, number];
export type Block = { readonly cell: Cell; readonly material: SandboxMaterial };

export type Sandbox = {
  readonly supply: number;
  readonly blocks: readonly Block[];
  /** the places of the flowers, x and z */
  readonly flowers: readonly Spot[];
};

export function emptySandbox(supply: number = DEFAULT_SUPPLY): Sandbox {
  return { supply, blocks: [], flowers: [] };
}

export const blocksLeft = (state: Sandbox): number => state.supply - state.blocks.length;
export const seedsLeft = (state: Sandbox): number => SEEDS - state.flowers.length;

const same = (a: readonly number[], b: readonly number[]): boolean => a.length === b.length && a.every((n, i) => n === b[i]);
const blockAt = (state: Sandbox, cell: Cell): Block | undefined => state.blocks.find((b) => same(b.cell, cell));
const flowerAt = (state: Sandbox, spot: Spot): boolean => state.flowers.some((f) => same(f, spot));
const inside = (cell: Cell): boolean => cell[1] >= LOWEST && cell[1] <= HIGHEST && Math.abs(cell[0]) <= REACH_X && Math.abs(cell[2]) <= REACH_Z;

// ---------------------------------------------------------------------------------------------------- what a touch does

/** a block put in a cell: when the cell is in the room, free, a block is left in the supply, and no flower stands under it */
export function place(state: Sandbox, cell: Cell, material: SandboxMaterial): Sandbox {
  if (!inside(cell) || blockAt(state, cell) || blocksLeft(state) <= 0) return state;
  if (cell[1] === LOWEST && flowerAt(state, [cell[0], cell[2]])) return state;
  return { ...state, blocks: [...state.blocks, { cell, material }] };
}

/** the block of a cell taken away: it goes back to the supply */
export function breakBlock(state: Sandbox, cell: Cell): Sandbox {
  return blockAt(state, cell) ? { ...state, blocks: state.blocks.filter((b) => !same(b.cell, cell)) } : state;
}

/** a flower put in a place of the ground that has no block on it, while there are seeds */
export function plant(state: Sandbox, spot: Spot): Sandbox {
  if (seedsLeft(state) <= 0 || flowerAt(state, spot) || blockAt(state, [spot[0], LOWEST, spot[1]])) return state;
  if (!inside([spot[0], LOWEST, spot[1]])) return state;
  return { ...state, flowers: [...state.flowers, spot] };
}

/** the flower of a place taken away: its seed comes back */
export function pullFlower(state: Sandbox, spot: Spot): Sandbox {
  return flowerAt(state, spot) ? { ...state, flowers: state.flowers.filter((f) => !same(f, spot)) } : state;
}

/** everything taken away, the supply as it is */
export const clearAll = (state: Sandbox): Sandbox => emptySandbox(state.supply);

/** a new supply: the sandbox starts again with it */
export const withSupply = (supply: number): Sandbox => emptySandbox(supply);

const NUMBER = "-?\\d+(?:\\.\\d+)?";
const KEY = new RegExp(`^(block|flower):[^:]*:(${NUMBER}),(${NUMBER}),(${NUMBER})$`);

/** what the world's key of a thing says it is and where (the key is made of the kind, the material and the place, docs/KIDS-WORLD.md, section 3) */
export function readKey(key: string): { kind: "block" | "flower"; at: readonly [number, number, number] } | null {
  const match = KEY.exec(key);
  return match ? { kind: match[1] as "block" | "flower", at: [Number(match[2]), Number(match[3]), Number(match[4])] } : null;
}

/** what a short touch on the world does in a mode, with a material: build puts a block on the face touched, break takes the thing touched, plant sows the ground */
export function touch(state: Sandbox, mode: Mode, material: SandboxMaterial, tap: Tap): Sandbox {
  if (tap.kind === "plot") return state;
  if (tap.kind === "ground") {
    if (mode === "build") return place(state, [tap.cell[0], LOWEST, tap.cell[1]], material);
    return mode === "plant" ? plant(state, [tap.cell[0], tap.cell[1]]) : state;
  }
  const thing = readKey(tap.key);
  if (!thing) return state;
  if (mode === "break") return thing.kind === "flower" ? pullFlower(state, [thing.at[0], thing.at[2]]) : breakBlock(state, thing.at);
  if (mode === "build" && thing.kind === "block") return place(state, [thing.at[0] + tap.normal[0], thing.at[1] + tap.normal[1], thing.at[2] + tap.normal[2]], material);
  return state;
}

/**
 * the frame the world draws under a mouse that rests on a place, which says what a press there would do: where a block
 * would stand (green), which block or flower would be taken away (pink), where a flower would grow (white). where a press
 * would change nothing (no blocks left, the place taken, a thing the mode does not use) there is no frame, and a touch
 * of a finger has none either: the world reports a hover to a mouse only
 */
export function highlightOf(state: Sandbox, mode: Mode, material: SandboxMaterial, tap: Tap | null): Highlight | null {
  if (!tap || tap.kind === "plot" || touch(state, mode, material, tap) === state) return null;
  if (tap.kind === "ground") return mode === "build" ? { cell: [tap.cell[0], tap.cell[1], LOWEST], tone: "good" } : { cell: [tap.cell[0], tap.cell[1]], tone: "soft" };
  // a press changed the state, so the thing under the mouse is a block or a flower of this sandbox
  const thing = readKey(tap.key);
  if (!thing) return null;
  if (mode === "break") return { cell: thing.kind === "flower" ? [thing.at[0], thing.at[2]] : [thing.at[0], thing.at[2], thing.at[1]], tone: "warn" };
  return { cell: [thing.at[0] + tap.normal[0], thing.at[2] + tap.normal[2], thing.at[1] + tap.normal[1]], tone: "good" };
}

// ---------------------------------------------------------------------------------------------------- ready walls

export type Wall = { readonly rows: number; readonly perRow: number };

/** the ready walls of a supply: every pair of factors, the rows no more than the blocks in a row (16 is 1 by 16, 2 by 8, 4 by 4; 7 is 1 by 7) */
export function wallsOf(supply: number): Wall[] {
  const out: Wall[] = [];
  for (let rows = 1; rows * rows <= supply; rows++) if (supply % rows === 0) out.push({ rows, perRow: supply / rows });
  return out;
}

/** a ready wall in the material: it takes the place of whatever blocks stood, the first block at the middle minus half a row; a flower under it is pulled and its seed comes back */
export function wall(state: Sandbox, wallOf: Wall, material: SandboxMaterial): Sandbox {
  const first = -Math.floor(wallOf.perRow / 2);
  const blocks: Block[] = [];
  for (let y = LOWEST; y < LOWEST + wallOf.rows; y++) for (let x = 0; x < wallOf.perRow; x++) blocks.push({ cell: [first + x, y, 0], material });
  return { ...state, blocks, flowers: state.flowers.filter((f) => !(f[1] === 0 && f[0] >= first && f[0] < first + wallOf.perRow)) };
}

// ---------------------------------------------------------------------------------------------------- the lines over the picture

/** what the line about the blocks says: nothing built yet, a flat wall, a thick wall (a full box more than one block deep), some of the supply, or the question when the blocks are gone and the wall is not flat */
export type WallLine =
  | { kind: "empty"; supply: number }
  | { kind: "wall"; rows: number; perRow: number; total: number }
  | { kind: "thick"; height: number; across: number; deep: number; total: number }
  | { kind: "placed"; placed: number; supply: number }
  | { kind: "question" };

/** what the line about the flowers says: the seeds there are, a flat bed, or the flowers there are */
export type BedLine = { kind: "seeds"; seeds: number } | { kind: "bed"; rows: number; perRow: number; total: number } | { kind: "count"; flowers: number };

/** how far a list of places reaches along each of its axes: the number of cells from the first to the last */
function span(list: readonly (readonly number[])[], axes: number): number[] {
  return Array.from({ length: axes }, (_, i) => {
    const values = list.map((p) => p[i]);
    return Math.max(...values) - Math.min(...values) + 1;
  });
}

/** the flat wall the blocks make, if they make one: a full box one block thick, its height the rows and its length the blocks in a row */
export function flatWall(blocks: readonly Block[]): { rows: number; perRow: number } | null {
  if (blocks.length === 0) return null;
  const [dx, dy, dz] = span(
    blocks.map((b) => b.cell),
    3,
  );
  if (dx * dy * dz !== blocks.length || Math.min(dx, dz) !== 1) return null;
  return { rows: dy, perRow: Math.max(dx, dz) };
}

/** the thick wall the blocks make, if they make one: a full box more than one block deep, written as its height, its blocks across (along x) and its blocks deep (along z), which multiplied are the blocks */
export function thickWall(blocks: readonly Block[]): { height: number; across: number; deep: number } | null {
  if (blocks.length === 0) return null;
  const [across, height, deep] = span(
    blocks.map((b) => b.cell),
    3,
  );
  return across * height * deep === blocks.length && Math.min(across, deep) > 1 ? { height, across, deep } : null;
}

/** the flat bed the flowers make, if they make one: a full rectangle */
export function flatBed(flowers: readonly Spot[]): { rows: number; perRow: number } | null {
  if (flowers.length === 0) return null;
  const [dx, dz] = span(flowers, 2);
  return dx * dz === flowers.length ? { rows: Math.min(dx, dz), perRow: Math.max(dx, dz) } : null;
}

export function wallLine(state: Sandbox): WallLine {
  const placed = state.blocks.length;
  if (placed === 0) return { kind: "empty", supply: state.supply };
  const flat = flatWall(state.blocks);
  if (flat) return { kind: "wall", ...flat, total: placed };
  const thick = thickWall(state.blocks);
  if (thick) return { kind: "thick", ...thick, total: placed };
  return blocksLeft(state) > 0 ? { kind: "placed", placed, supply: state.supply } : { kind: "question" };
}

export function bedLine(state: Sandbox): BedLine {
  if (state.flowers.length === 0) return { kind: "seeds", seeds: seedsLeft(state) };
  const flat = flatBed(state.flowers);
  return flat ? { kind: "bed", ...flat, total: state.flowers.length } : { kind: "count", flowers: state.flowers.length };
}

// ---------------------------------------------------------------------------------------------------- the picture

/** the form of the word "row" a number asks for in a language: one, few or many (a language with fewer forms has the same text under each) */
export function rowForm(count: number, language: string): "one" | "few" | "many" {
  const category = new Intl.PluralRules(language).select(count);
  return category === "one" || category === "few" ? category : "many";
}

/** the picture of the world for a sandbox: the blocks where they are, and the flowers */
export function sandboxPicture(state: Sandbox): Picture {
  return [
    { word: "blocks", list: state.blocks.map((b) => ({ cell: b.cell, material: b.material })) },
    { word: "decor", flowers: state.flowers },
  ];
}
