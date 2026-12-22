import * as THREE from "three";

/**
 * many boxes laid into one shape (one geometry, a call to the screen for each group of faces), with the faces no camera sees left out. a box here is drawn as three.js draws a box of one
 * unit scaled to its size: the same corners, the same normals, the same corners of the picture on each face, so a shape laid from boxes looks as the batch of the same boxes did. what is
 * left out is only what no camera can see: the face of a box that lies whole against a box of the same size of something that is not seen through, and the face that looks down from the
 * ground.
 */

export type Triple = readonly [number, number, number];

/** a box to lay: its middle and its size, and its own colour (linear, as an instance's colour is) when the shape has colours */
export type Laid = { at: Triple; size: Triple; colour?: THREE.Color };

/** the faces of a box in the order three.js makes them: toward +x, -x, +y, -y, +z, -z */
export const FACE_STEPS: readonly Triple[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
const FACES = 6;
/** the face that looks down */
const DOWN = 3;
const CORNERS = 4;
const INDICES = 6;
const UNIT = new THREE.BoxGeometry(1, 1, 1);
const UNIT_POSITION = UNIT.getAttribute("position").array as Float32Array;
const UNIT_NORMAL = UNIT.getAttribute("normal").array as Float32Array;
const UNIT_UV = UNIT.getAttribute("uv").array as Float32Array;
const UNIT_INDEX = (UNIT.getIndex() as THREE.BufferAttribute).array as ArrayLike<number>;
/** the largest corner number a 16-bit index holds */
const SHORT_INDEX = 65535;
const SLACK = 1e-6;

/**
 * a place as one number, read to a 512th of a block (two places closer than that are one place), for places within 128 blocks of the middle of the world each way: 17 bits for each
 * axis, 51 in all, which a number holds whole. a place farther out has no number (null), and is never found as a neighbour
 */
const FINE = 512;
const AXIS = 2 ** 17;
const HALF_AXIS = AXIS / 2;
export function placeKey(x: number, y: number, z: number): number | null {
  const qx = Math.round(x * FINE) + HALF_AXIS;
  const qy = Math.round(y * FINE) + HALF_AXIS;
  const qz = Math.round(z * FINE) + HALF_AXIS;
  if (qx < 0 || qx >= AXIS || qy < 0 || qy >= AXIS || qz < 0 || qz >= AXIS) return null;
  return (qx * AXIS + qy) * AXIS + qz;
}
const sizeKey = (size: Triple): string => `${Math.round(size[0] * FINE)},${Math.round(size[1] * FINE)},${Math.round(size[2] * FINE)}`;

/** the boxes of a list by their size and their place, so the box of the same size against a face of another is found at once */
export type Cells = Map<string, Map<number, number>>;

/** the boxes of the list that hide what lies against them (`solid`, all of them when left out), by their size and their place */
export function cellsOf(list: readonly Laid[], solid: (b: number) => boolean = () => true): Cells {
  const cells: Cells = new Map();
  list.forEach((box, b) => {
    if (!solid(b)) return;
    const key = placeKey(box.at[0], box.at[1], box.at[2]);
    if (key === null) return;
    const size = sizeKey(box.size);
    let same = cells.get(size);
    if (!same) {
      same = new Map();
      cells.set(size, same);
    }
    if (!same.has(key)) same.set(key, b);
  });
  return cells;
}

/** the number of the box of the same size that lies against a box across one of its faces, the two faces covering each other whole; -1 when there is none */
export function neighbourOf(cells: Cells, box: Laid, face: number): number {
  const same = cells.get(sizeKey(box.size));
  if (!same) return -1;
  const s = FACE_STEPS[face];
  const key = placeKey(box.at[0] + s[0] * box.size[0], box.at[1] + s[1] * box.size[1], box.at[2] + s[2] * box.size[2]);
  return key === null ? -1 : (same.get(key) ?? -1);
}

/** for each face of each box of a list (box * 6 + face), the number in the cells' list of the box of the same size that lies against it, or -1 */
export function neighbourTable(list: readonly Laid[], cells: Cells): Int32Array {
  const table = new Int32Array(list.length * FACES).fill(-1);
  list.forEach((box, b) => {
    const same = cells.get(sizeKey(box.size));
    if (!same) return;
    for (let face = 0; face < FACES; face++) {
      const s = FACE_STEPS[face];
      const key = placeKey(box.at[0] + s[0] * box.size[0], box.at[1] + s[1] * box.size[1], box.at[2] + s[2] * box.size[2]);
      if (key !== null) table[b * FACES + face] = same.get(key) ?? -1;
    }
  });
  return table;
}

/** whether a face looks down from the height of the ground or lower: it is seen only from under the ground, where no camera goes */
export const underFloor = (box: Laid, face: number, floor: number): boolean => face === DOWN && box.at[1] - box.size[1] / 2 <= floor + SLACK;

/** the faces of a list that are not drawn: those against a box of the list's cells, and those that look down from the ground */
export function hiddenBy(list: readonly Laid[], cells: Cells, floor = -Infinity): (b: number, face: number) => boolean {
  const next = neighbourTable(list, cells);
  return (b, face) => underFloor(list[b], face, floor) || next[b * FACES + face] >= 0;
}

export type Merged = {
  geometry: THREE.BufferGeometry;
  /** for each triangle of the shape, the number of the box it belongs to in the list */
  owners: Uint32Array;
  /** how many faces were left out */
  hidden: number;
};

/**
 * lays the boxes into one shape, leaving out the faces `hidden` says. `groupOf(face)` puts a face of a box in a group of the shape (the material of that face: the sides, the top, the
 * bottom), and the groups are in the order of their numbers, each the material of its number; with no `groupOf` the shape is one group
 */
export function mergeBoxes(list: readonly Laid[], hidden: (b: number, face: number) => boolean, groupOf: (face: number) => number = () => 0, coloured = false): Merged {
  // which faces are drawn, a bit for each face of a box, and how many in each group
  const shown = new Uint8Array(list.length);
  const counts = new Map<number, number>();
  let gone = 0;
  for (let b = 0; b < list.length; b++) {
    for (let face = 0; face < FACES; face++) {
      if (hidden(b, face)) {
        gone++;
        continue;
      }
      shown[b] |= 1 << face;
      const g = groupOf(face);
      counts.set(g, (counts.get(g) ?? 0) + 1);
    }
  }
  const groups = [...counts.keys()].sort((x, y) => x - y);
  const count = groups.reduce((n, g) => n + (counts.get(g) as number), 0);
  const position = new Float32Array(count * CORNERS * 3);
  const normal = new Float32Array(count * CORNERS * 3);
  const uv = new Float32Array(count * CORNERS * 2);
  const colour = coloured ? new Float32Array(count * CORNERS * 3) : null;
  const index = count * CORNERS > SHORT_INDEX ? new Uint32Array(count * INDICES) : new Uint16Array(count * INDICES);
  const owners = new Uint32Array(count * 2);
  const geometry = new THREE.BufferGeometry();
  let f = 0;
  for (const g of groups) {
    geometry.addGroup(f * INDICES, (counts.get(g) as number) * INDICES, g);
    for (let b = 0; b < list.length; b++) {
      if (shown[b] === 0) continue;
      const box = list[b];
      for (let face = 0; face < FACES; face++) {
        if ((shown[b] & (1 << face)) === 0 || groupOf(face) !== g) continue;
        for (let c = 0; c < CORNERS; c++) {
          const from = face * CORNERS + c;
          const to = f * CORNERS + c;
          for (let k = 0; k < 3; k++) {
            position[to * 3 + k] = box.at[k] + UNIT_POSITION[from * 3 + k] * box.size[k];
            normal[to * 3 + k] = UNIT_NORMAL[from * 3 + k];
          }
          uv[to * 2] = UNIT_UV[from * 2];
          uv[to * 2 + 1] = UNIT_UV[from * 2 + 1];
          if (colour && box.colour) {
            colour[to * 3] = box.colour.r;
            colour[to * 3 + 1] = box.colour.g;
            colour[to * 3 + 2] = box.colour.b;
          }
        }
        // the two triangles of the face, as the unit box has them, moved to where its corners are now
        for (let i = 0; i < INDICES; i++) index[f * INDICES + i] = UNIT_INDEX[face * INDICES + i] - face * CORNERS + f * CORNERS;
        owners[f * 2] = b;
        owners[f * 2 + 1] = b;
        f++;
      }
    }
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  if (colour) geometry.setAttribute("color", new THREE.BufferAttribute(colour, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return { geometry, owners, hidden: gone };
}

/**
 * a box of one unit whose faces are three groups and not six: the four sides (the material of number 0), the top (number 2) and the bottom (number 3), so a batch of boxes with the six
 * materials of a block of the world ([side, side, top, bottom, side, side]) is three calls to the screen and not six. its corners are those of three.js's box
 */
export function sidedUnitBox(width = 1, height = 1, depth = 1): THREE.BoxGeometry {
  const box = new THREE.BoxGeometry(width, height, depth);
  const index = box.getIndex() as THREE.BufferAttribute;
  const order = [0, 1, 4, 5, 2, 3];
  const reordered = new Uint16Array(index.count);
  order.forEach((face, slot) => reordered.set((index.array as Uint16Array).subarray(face * INDICES, face * INDICES + INDICES), slot * INDICES));
  box.setIndex(new THREE.BufferAttribute(reordered, 1));
  box.clearGroups();
  box.addGroup(0, INDICES * 4, 0);
  box.addGroup(INDICES * 4, INDICES, 2);
  box.addGroup(INDICES * 5, INDICES, 3);
  return box;
}

/** the group of a face of a block of the world's six materials: the sides one group (0), the top (2), the bottom (3) */
export const blockGroup = (face: number): number => (face === 2 || face === 3 ? face : 0);

/** the group of a face by the six materials a box has: the first of the six that is the same material as the face's own, so faces of one material are one group and one call to the screen */
export const groupsBy =
  (materials: readonly unknown[]) =>
  (face: number): number =>
    materials.indexOf(materials[face]);
