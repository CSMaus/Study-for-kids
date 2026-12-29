import type { BurrowData } from "../types";

/**
 * the cave behind the mine of the dragons as numbers: one narrow tunnel in dark rock that winds from the daylight (south, +z) to its blocked end (north). the middle of its floor at a place
 * along z is `middleAt`; its walls stand `half` from the middle, measured across the way. what stops the hero is told here too, slice by slice, so the wall one sees is the wall one meets.
 */
export const CAVE = { w: 16, h: 46, high: 4, half: 1.6 } as const;
/** where the tunnel begins and ends along z: the daylight, and the fallen rock */
export const ENDS = { south: 21, north: -20.5 } as const;
const WIND = { far: 3.4, long: 0.21, more: 0.9, second: 0.47 } as const;

/** the middle of the way at a place along z, and how much it goes aside for a block forward */
export function middleAt(z: number): { x: number; slope: number } {
  // (straight by the daylight, so the one who comes in sees the first bend and not a wall)
  const s = Math.min(1, Math.max(0, (ENDS.south - z) / 14));
  const grow = s * s * (3 - 2 * s);
  const x = WIND.far * Math.sin((ENDS.south - z) * WIND.long) + WIND.more * Math.sin((ENDS.south - z) * WIND.second);
  const next = WIND.far * WIND.long * Math.cos((ENDS.south - z) * WIND.long) + WIND.more * WIND.second * Math.cos((ENDS.south - z) * WIND.second);
  return { x: x * grow, slope: -next * grow - (x * 6 * s * (1 - s)) / 14 };
}
/** how far the wall is from the middle along x there */
export const wallAt = (z: number): number => CAVE.half * Math.hypot(1, middleAt(z).slope);

/** the timbers near the way in, as in the mine: where they stand along z, how thick a post is */
export const FRAMES: readonly number[] = [18, 11.5, 5];
export const POST = { thick: 0.34, high: 3.05, in: 0.12 } as const;

/** the rune gate before the blocked end: where it stands along z, how many lamps it has (one for each riddle), how near the hero comes to it to read it, and where the hero is stopped */
export const GATE = { z: -19, lamps: 10, reach: 3.4, stop: -18.62 } as const;

export type CaveBox = { min: readonly [number, number, number]; max: readonly [number, number, number] };
const SLICE = 0.25;
const SHELL = 2;
export function caveBodies(): CaveBox[] {
  const out: CaveBox[] = [];
  for (let z = ENDS.north; z < ENDS.south; z += SLICE) {
    const [x, off] = [middleAt(z + SLICE / 2).x, wallAt(z + SLICE / 2)];
    out.push({ min: [x - off - SHELL, 0, z], max: [x - off, CAVE.high, z + SLICE] }, { min: [x + off, 0, z], max: [x + off + SHELL, CAVE.high, z + SLICE] });
  }
  for (const z of [ENDS.south, ENDS.north - 1]) out.push({ min: [middleAt(z).x - 4, 0, z], max: [middleAt(z).x + 4, CAVE.high, z + 1] });
  // the gate and the crystals behind it, across the whole way
  out.push({ min: [middleAt(GATE.z).x - 3, 0, ENDS.north], max: [middleAt(GATE.z).x + 3, CAVE.high, GATE.stop] });
  for (const z of FRAMES)
    for (const side of [-1, 1]) {
      const x = middleAt(z).x + side * (wallAt(z) - POST.in);
      out.push({ min: [x - POST.thick / 2, 0, z - POST.thick / 2], max: [x + POST.thick / 2, POST.high, z + POST.thick / 2] });
    }
  return out;
}

const COME_IN = 14.5;
const DOOR = 17.8;
export const data: BurrowData = {
  id: "cave",
  name: "walk.ground.cave",
  set: null,
  third: "walk.ground.cave",
  grid: { w: CAVE.w, h: CAVE.h, wallHeight: CAVE.high },
  ownLight: true,
  floor: (gx, gy) => {
    const [x, z] = [gx + 1 / 2 - CAVE.w / 2, gy + 1 / 2 - CAVE.h / 2];
    return gx >= 0 && gx < CAVE.w && z > ENDS.north - 1 && z < ENDS.south + 1 && Math.abs(x - middleAt(z).x) < wallAt(z) + 1;
  },
  doors: [],
  chests: [],
  seats: [],
  finds: [],
  spawn: { cave: { at: [middleAt(COME_IN).x, 0, COME_IN], look: [middleAt(COME_IN - 6).x, 1.6, COME_IN - 6] } },
  views: {
    main: { position: [0, 30, 40], target: [0, 0, 0] },
    door: { position: [middleAt(18).x, 2, 18], target: [middleAt(8).x, 1.4, 8] },
    near: { position: [middleAt(6).x, 2, 6], target: [middleAt(0).x, 1.4, 0] },
    top: { position: [0, 60, 0.1], target: [0, 0, 0] },
  },
  windows: [],
  ground: () => 0,
  water: null,
  up: { at: [middleAt(ENDS.south).x, 0, ENDS.south - 0.4], zone: { x0: middleAt(DOOR).x - 3, x1: middleAt(DOOR).x + 3, z0: DOOR, z1: ENDS.south } },
};
