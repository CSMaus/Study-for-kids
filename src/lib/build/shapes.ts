import type { MaterialId } from "@/world/materials";
import type { BuildMaterial } from "./plots";

/**
 * what a block of each material of building looks like in the world: the boxes it is made of, each of a painted sheet of the world (src/world/materials.ts). most are one whole cell of
 * one sheet; a bed of flowers is half a cell high, and a lantern is a foot of stone, a pane that shines by night as the windows of the houses do, and a little roof. the village
 * (src/lib/sandboxYard.ts, `builtWords`) and the plot in hand (site.ts) both draw a block from this one list, so the block the child puts is the block that stands in the village.
 * the sheets are those the village already draws, but amber and moonstone, which are their own: a village with every material built on it takes two calls to the screen more
 */

/** one box of a block: its sheet, its size in cells (across, high, along), and how high its middle is over the foot of the cell */
export type ShapePart = { readonly as: MaterialId; readonly size: readonly [number, number, number]; readonly lift: number };

const WHOLE: readonly [number, number, number] = [1, 1, 1];
const MIDDLE = 0.5;
const whole = (as: MaterialId): readonly ShapePart[] => [{ as, size: WHOLE, lift: MIDDLE }];

const SHAPES: Record<BuildMaterial, readonly ShapePart[]> = {
  sand: whole("sand"),
  planks: whole("planks"),
  cobble: whole("stone"),
  turf: whole("grass"),
  brick: whole("brick"),
  tile: whole("roofPink"),
  glass: whole("window"),
  amber: whole("amber"),
  moonstone: whole("moonstone"),
  lantern: [
    { as: "stone", size: [0.5, 0.2, 0.5], lift: 0.1 },
    { as: "window", size: [0.4, 0.5, 0.4], lift: 0.45 },
    { as: "roofPink", size: [0.6, 0.2, 0.6], lift: 0.8 },
  ],
  flowers: [{ as: "flowerBox", size: [1, 0.5, 1], lift: 0.25 }],
};

/** the boxes of a block of a material */
export const shapeOf = (material: BuildMaterial): readonly ShapePart[] => SHAPES[material];

/** the sheet a material is known by (the ghost of the block, the colour of its dust): that of its largest box */
export const BUILT_AS: Record<BuildMaterial, MaterialId> = { sand: "sand", planks: "planks", cobble: "stone", turf: "grass", brick: "brick", tile: "roofPink", glass: "window", amber: "amber", moonstone: "moonstone", lantern: "window", flowers: "flowerBox" };

/**
 * the voice a block lands with: one of the four knocks of step 1 (src/game/sounds.json, `block.sand`, `block.planks`, `block.cobble`, `block.turf`). the earned materials have no
 * voices of their own yet and knock as the nearest of the four
 */
export const VOICE_OF: Record<BuildMaterial, "sand" | "planks" | "cobble" | "turf"> = { sand: "sand", planks: "planks", cobble: "cobble", turf: "turf", brick: "cobble", tile: "cobble", glass: "cobble", amber: "cobble", moonstone: "cobble", lantern: "planks", flowers: "turf" };

/** every sheet the blocks are drawn with, each once */
export const SHAPE_SHEETS: readonly MaterialId[] = [...new Set(Object.values(SHAPES).flatMap((parts) => parts.map((p) => p.as)))];
