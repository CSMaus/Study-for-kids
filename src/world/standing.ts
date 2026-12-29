import type * as THREE from "three";
import { lookMode } from "../look/mode";
import { MATERIALS, type MaterialId } from "./materials";
import { blockGroup, cellsOf, hiddenBy, mergeBoxes, type Laid } from "./merge";
import { SLAB_SIZE } from "./solids";
import { PLATE_SIZE, type Item, type Vec3 } from "./vocabulary";

/**
 * the things of a picture that stand whole and are laid into one shape for each material (world/merge.ts): the blocks, the plates and the boxes of any size. what moves by itself (a block
 * that grows in, one that goes) stays a batch of its own; what is thin and thickens with the distance (a rail, a post, a flower) and what is made of parts (a lid, a chest) is drawn in its
 * own way. view.ts draws what this lays; the tests count it.
 */

const UNIT: Vec3 = [1, 1, 1];
/**
 * the plate of the square and of a path in the new look fills its whole cell: the painted tile has its own dark joint (src/look/faces.ts, `pathTop`), and a plate narrower than its
 * cell leaves a strip of the bright painted grass between two tiles. the old look keeps the narrow plate, whose joint is the pale ground
 */
const WHOLE_PLATE: Vec3 = [1, PLATE_SIZE[1], 1];
const PAVING: ReadonlySet<MaterialId> = new Set<MaterialId>(["squareTile", "pathTile"]);
const plateOf = (material: MaterialId): Vec3 => (PAVING.has(material) && lookMode() === "new" ? WHOLE_PLATE : PLATE_SIZE);

/** a thing that stands whole: the thing, the size it is laid with and its material */
export type Standing = { item: Item; size: Vec3; material: MaterialId };

/** the size and the material a thing is laid with when it stands whole; null for a thing that is not laid */
export function layOf(item: Item): { size: Vec3; material: MaterialId } | null {
  if (item.kind === "block") return { size: UNIT, material: item.material };
  if (item.kind === "slab") return item.material === undefined ? { size: SLAB_SIZE, material: "slab" } : { size: plateOf(item.material), material: item.material };
  if (item.kind === "box") return { size: item.size, material: item.material };
  return null;
}

/** the things of a list that are laid (`layOf`), with their sizes and materials */
export function standingOf(items: readonly Item[]): Standing[] {
  const out: Standing[] = [];
  for (const item of items) {
    const laid = layOf(item);
    if (laid) out.push({ item, ...laid });
  }
  return out;
}

/** one shape of a material: its geometry, and for each of its triangles the thing it belongs to */
export type LaidShape = { material: MaterialId; geometry: THREE.BufferGeometry; owners: Uint32Array; items: readonly Item[] };

/**
 * the shapes of the things that stand, one for each material: no face against a thing of the same size, none that looks down from the ground (`floor`). `groupsOf(material)` puts each
 * face in the group of its material (a face of a box takes the material of its number of the six); by default the sides, the top and the bottom are three groups
 */
export function layStanding(list: readonly Standing[], floor: number, groupsOf: (material: MaterialId) => (face: number) => number = () => blockGroup): LaidShape[] {
  if (list.length === 0) return [];
  const cells = cellsOf(list.map((s): Laid => ({ at: s.item.at, size: s.size })));
  const shapes: LaidShape[] = [];
  for (const material of MATERIALS) {
    const same = list.filter((s) => s.material === material);
    if (same.length === 0) continue;
    const boxes = same.map((s): Laid => ({ at: s.item.at, size: s.size }));
    const laid = mergeBoxes(boxes, hiddenBy(boxes, cells, floor), groupsOf(material));
    shapes.push({ material, geometry: laid.geometry, owners: laid.owners, items: same.map((s) => s.item) });
  }
  return shapes;
}

/** what the shapes ask of the screen: a call for each group of faces, and their triangles */
export function costOf(shapes: readonly LaidShape[]): { draws: number; triangles: number } {
  const CORNERS_OF_A_TRIANGLE = 3;
  return shapes.reduce(
    (cost, s) => ({ draws: cost.draws + s.geometry.groups.length, triangles: cost.triangles + (s.geometry.getIndex()?.count ?? 0) / CORNERS_OF_A_TRIANGLE }),
    { draws: 0, triangles: 0 },
  );
}
