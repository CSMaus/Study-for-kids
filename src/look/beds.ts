/**
 * the beds of flowers of the village in the new look: a bed is a model from a file (`bed-2x2`, `bed-3x2`, `bed-3x3`: a border of hewn stones round dark earth), and a flower of a yard is
 * a whole bunch of flowers of its shape (`bunch-0` … `bunch-2`), one bunch where the picture has one flower, so rows of flowers are the same rows. the village says where they stand.
 */

export type BedStand = { at: readonly [number, number]; size: readonly [number, number] };
export type BunchStand = { at: readonly [number, number]; shape: number; scale: number };

const beds: BedStand[] = [];
const bunches: BunchStand[] = [];
export function noteBeds(bedList: readonly BedStand[], bunchList: readonly BunchStand[]): void {
  beds.length = 0;
  beds.push(...bedList);
  bunches.length = 0;
  bunches.push(...bunchList);
}
export const bedStands = (): readonly BedStand[] => beds;
export const bunchStands = (): readonly BunchStand[] => bunches;

export const BUNCH_SHAPES = 3;
export const bunchModel = (shape: number): string => `bunch-${shape}`;
/** the models of the beds there are, by their size in cells; a bed that lies the other way is the same model turned a quarter */
const BED_SIZES: readonly (readonly [number, number])[] = [
  [2, 2],
  [3, 2],
  [3, 3],
];
const QUARTER = Math.PI / 2;
export function bedModel(bed: BedStand): { name: string; turn: number } | null {
  for (const [w, d] of BED_SIZES) {
    if (bed.size[0] === w && bed.size[1] === d) return { name: `bed-${w}x${d}`, turn: 0 };
    if (bed.size[0] === d && bed.size[1] === w) return { name: `bed-${w}x${d}`, turn: QUARTER };
  }
  return null;
}
/** every model a village with beds asks for */
export const BED_MODELS: readonly string[] = [...BED_SIZES.map(([w, d]) => `bed-${w}x${d}`), ...Array.from({ length: BUNCH_SHAPES }, (_, k) => bunchModel(k))];

/** whether a point of the ground is in a bed (no grass of the meadow stands there) */
export const inBed = (x: number, z: number, margin = 0): boolean => beds.some((b) => Math.abs(x - b.at[0]) <= b.size[0] / 2 + margin && Math.abs(z - b.at[1]) <= b.size[1] / 2 + margin);

const EARTH = "earth";
const NEAR = 0.3;
/** nothing of a bed of the picture is higher than this */
const LOW = 0.9;
/** whether a thing of the picture is drawn by the models of the beds: the plate of earth of a bed, or a flower where a bunch stands */
export function ofBeds(item: { kind: string; material?: string; at: readonly number[] }): boolean {
  if (item.at.length < 3) return false;
  const [x, y, z] = item.at;
  if (item.kind === "box" && item.material === EARTH) return y < LOW && beds.some((b) => Math.abs(b.at[0] - x) < NEAR && Math.abs(b.at[1] - z) < NEAR);
  return item.kind === "flower" && bunches.some((b) => Math.abs(b.at[0] - x) < NEAR && Math.abs(b.at[1] - z) < NEAR);
}
