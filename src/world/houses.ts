import type { MaterialId } from "./materials";
import type { BuildExtra, BuildPart, DecorWord, FlowerVariety, Picture, Vec2, Vec3 } from "./vocabulary";

/**
 * a finished house of the new kind, made only of the words of the world: a floor, a ring of walls with the door in the
 * middle of the front and a window at each side of it, a belt of logs, a roof that stands out past the walls, a ridge, a
 * chimney, and round it a garden, a path, lamps and a fence with a gate. the gallery shows these; a theme builds its own
 * from the same words. the house is `width` by `depth` blocks, both odd, its middle at x 0 and z 0, its front toward +z.
 */

export type HouseSpec = {
  width: 5 | 7;
  depth: 3 | 5;
  /** the material of the walls between the log corners: stone, or light plaster */
  walls: MaterialId;
  floor: MaterialId;
  roof: MaterialId;
};

export type House = {
  parts: BuildPart[];
  extras: BuildExtra[];
  /** how many parts each named group of the building has, in the order they are built */
  groups: number[];
  /** the garden, the path, the lamps and the fence of the finale, as one decor word that stands at once */
  yard: DecorWord;
  /** where the reward cat sits */
  cat: Vec2;
};

const FLOOR_Y = 1;
const LOWER_Y = 2;
const UPPER_Y = 3;
const BELT_Y = 4;
const DOOR_SIZE: Vec3 = [0.96, 2, 0.2];
const PORCH_SIZE: Vec3 = [1.7, 0.5, 0.8];
const WINDOW_BOX: Vec3 = [0.9, 0.3, 0.3];
const DOOR_FRONT = 0.4;
const PORCH_FRONT = 0.9;
const BOX_FRONT = 0.65;
const DOOR_MIDDLE = 2.5;
const PORCH_MIDDLE = 0.75;
const BOX_MIDDLE = 2.6;
const GARDEN_ROWS = 2;
const GARDEN_FROM = 2;
const GARDEN_SIDE = 3;
const PATH_FROM = 2;
const PATH_LENGTH = 4;
const LAMP_SIDE = 1.4;
const LAMP_FRONT = 1.7;
const FENCE_FRONT = 6;
const FENCE_SIDE = 5;
const CAT_FRONT = 3.4;
const VARIETIES = 3;

const block = (material: MaterialId, x: number, y: number, z: number): BuildPart => ({ kind: "block", material, at: [x, y, z] });
const spanOf = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

export function buildHouse(spec: HouseSpec): House {
  const hw = (spec.width - 1) / 2;
  const hd = (spec.depth - 1) / 2;
  const parts: BuildPart[] = [];
  const groups: number[] = [];
  const close = (from: number): number => {
    groups.push(parts.length - from);
    return parts.length;
  };
  // the ring of the walls: every cell on the edge of the floor, the corners being logs; the door cell in the middle of the front is left open
  const ring = (y: number, material: (x: number, z: number) => MaterialId, skipDoor: boolean): void => {
    for (let z = -hd; z <= hd; z++) {
      for (let x = -hw; x <= hw; x++) {
        if (Math.abs(x) !== hw && Math.abs(z) !== hd) continue;
        if (skipDoor && x === 0 && z === hd) continue;
        parts.push(block(material(x, z), x, y, z));
      }
    }
  };
  const corner = (x: number, z: number): boolean => Math.abs(x) === hw && Math.abs(z) === hd;
  const windows = new Set<string>([`${hw - 1},${hd}`, `${-(hw - 1)},${hd}`, `${hw},0`, `${-hw},0`, `0,${-hd}`]);
  let from = 0;
  for (let z = -hd; z <= hd; z++) for (let x = -hw; x <= hw; x++) parts.push(block(spec.floor, x, FLOOR_Y, z));
  from = close(from);
  ring(LOWER_Y, (x, z) => (corner(x, z) ? "log" : spec.walls), true);
  from = close(from);
  const upperFrom = parts.length;
  ring(UPPER_Y, (x, z) => (corner(x, z) ? "log" : windows.has(`${x},${z}`) ? "window" : spec.walls), true);
  from = close(from);
  ring(BELT_Y, () => "log", false);
  from = close(from);
  // the roof: layers of two rows each, from the eaves in toward the ridge, every row reaching a block past the walls at the ends and at the eaves
  for (let k = 0; k <= hd; k++) {
    const row = hd + 1 - k;
    for (let x = -(hw + 1); x <= hw + 1; x++) parts.push(block(spec.roof, x, BELT_Y + k, row), block(spec.roof, x, BELT_Y + k, -row));
    from = close(from);
  }
  // the ridge, the logs that fill the two ends under it, and the chimney
  const ridgeY = BELT_Y + hd + 1;
  for (let x = -(hw + 1); x <= hw + 1; x++) parts.push(block(spec.roof, x, ridgeY, 0));
  for (const side of [-1, 1]) {
    for (let k = 1; k <= hd; k++) for (let z = -(hd - k); z <= hd - k; z++) parts.push(block("log", side * hw, BELT_Y + k, z));
  }
  parts.push(block("brick", hw - 1, ridgeY, -1), block("brick", hw - 1, ridgeY + 1, -1));
  from = close(from);
  // the garden: two rows of flowers of the three kinds on each side of the path
  for (const row of spanOf(GARDEN_ROWS)) {
    for (const x of [...spanOf(GARDEN_SIDE).map((i) => -(hw + 1 + i)), ...spanOf(GARDEN_SIDE).map((i) => hw + 1 + i)]) {
      parts.push({ kind: "flower", at: [x, hd + GARDEN_FROM + row], variety: (Math.abs(x + row) % VARIETIES) as FlowerVariety });
    }
  }
  close(from);
  const front = hd;
  const extras: BuildExtra[] = [
    { along: upperFrom, part: { kind: "box", material: "doorLeaf", at: [0, DOOR_MIDDLE, front + DOOR_FRONT], size: DOOR_SIZE } },
    { along: upperFrom, part: { kind: "box", material: "porch", at: [0, PORCH_MIDDLE, front + PORCH_FRONT], size: PORCH_SIZE } },
    { along: upperFrom, part: { kind: "box", material: "flowerBox", at: [-(hw - 1), BOX_MIDDLE, front + BOX_FRONT], size: WINDOW_BOX } },
    { along: upperFrom, part: { kind: "box", material: "flowerBox", at: [hw - 1, BOX_MIDDLE, front + BOX_FRONT], size: WINDOW_BOX } },
  ];
  const yard: DecorWord = {
    word: "decor",
    tiles: spanOf(PATH_LENGTH).map((i): Vec2 => [0, hd + PATH_FROM + i]),
    lamps: [[-LAMP_SIDE, front + LAMP_FRONT], [LAMP_SIDE, front + LAMP_FRONT]],
    fence: { from: [-(hw + FENCE_SIDE), hd + FENCE_FRONT], to: [hw + FENCE_SIDE, hd + FENCE_FRONT], gate: 0 },
    standing: true,
  };
  return { parts, extras, groups, yard, cat: [0, hd + CAT_FRONT] };
}

/** a finished house with its yard, by day; by night it also has the reward cat on the path, and the night */
export function housePicture(spec: HouseSpec, night: boolean): Picture {
  const house = buildHouse(spec);
  return [
    { word: "build", parts: house.parts, extras: house.extras, placed: house.parts.length, building: 0 },
    house.yard,
    ...(night ? [{ word: "finale" as const, cat: house.cat }] : []),
  ];
}
