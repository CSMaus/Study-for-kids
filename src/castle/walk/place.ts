import type { BurrowId } from "../burrow/ids";
import type { DoorId, PictureId, RoomId } from "../ids";
import { recordRoom, solidsShown } from "../kit/builder";
import { onFloorOf } from "../kit/check";
import { cellsOf, drain, gapOf, takenNear, CELL, HIGH, LOW, SLICE_CELLS, type Cells, type Steps } from "../kit/reach";
import type { CastleState, ChestSpot, Door, FindSpot, Layer, Layers, RoomData, RoomModule, Seat, SignSpot, Solid, Vec3 } from "../types";
import { settingOf } from "../plan/setting";
import { doorState, shutWays, signLeadsTo, type DoorState } from "./access";
import type { PlaceGate } from "./gates";
import { cellOf, centreX, centreZ, settle, surfaceFrom, type Stand } from "./grid";
import { STOP_HEIGHT, CAMERA_UNDER_TOP, EJECT_REACH, OPEN_BELOW, RADIUS } from "./tuning";

/**
 * a place the child walks in: the grid of a room in a state of its layers, or of the world outside. it holds what the walk needs of it: where one comes in by each door, the doors as places
 * to walk into, the seats, the chests, the finds. the checks of the walk and the walk itself read this and nothing else, so what is checked is what is walked.
 */

/** a room of the castle, a place of the burrow under the old stump (burrow/ids.ts: no room of the castle), or the world outside */
export type PlaceId = RoomId | BurrowId | "world";

/** the ground a walker's middle must be in to go through a door */
export type Zone = { x0: number; x1: number; z0: number; z1: number };

export type Spawn = Stand & { yaw: number; /** how far up or down one looks when one comes in, when it is not level (down from the platform of the burrow, over its whole hall) */ pitch?: number };

export type DoorSpot = {
  id: string;
  to: PlaceId;
  /** the middle of the doorway on the floor */
  at: Vec3;
  zone: Zone;
  /** the height of the floor the door is on */
  floor: number;
  state: DoorState;
  picture?: PictureId;
  /** the door is gone through with the key of action, not by walking into its doorway (the castle's entrance from the court): in the doorway the line of the key says so */
  key?: true;
  /** the id of the line of the key at a door gone through with the key, when it is not the castle's (the root one goes up by in the burrow) */
  say?: string;
};

/** a sign as the walk has it: the thing to touch, and the place its link leads to */
export type PlaceSign = SignSpot & { to: PlaceId };

/** the space of a place, for the camera that follows the hero: the ground a camera may be over, and the height it stays under (Infinity where the place is open to the sky) */
export type Shell = { inside(x: number, z: number): boolean; top: number; /** the height the camera stays above, when it is not a little over 0 (a place whose ground goes under 0: the river of the burrow) */ low?: number };

export type Place = {
  id: PlaceId;
  cells: Cells;
  radius: number;
  /** the space the camera keeps to; a place that has none (a place made by hand in a check) is taken as open */
  shell?: Shell;
  /** the tops of the low things and what is over the head, for the jump; a place that has none has nothing to jump on */
  heights?: Heights;
  /** where one comes in, by the id of the door one comes by (the world also has `village`) */
  spawns: Readonly<Record<string, Spawn>>;
  doors: readonly DoorSpot[];
  seats: readonly Seat[];
  chests: readonly ChestSpot[];
  finds: readonly FindSpot[];
  /** the signs that take the one who touches them by their link to another place; a place that has none leaves this out */
  signs?: readonly PlaceSign[];
  /** what the grid was made from: the checks hold the walk against these, which are not the grid */
  solids: readonly Solid[];
  /** the grounds of the place that have a name of their own on the small map (the training camp, the village, the sandbox, the river); the first that holds the hero is the one named. a place that has none leaves this out */
  grounds?: readonly Ground[];
  /** the doors of the houses of the village, opened and shut with the key of action (gates.ts); a place that has none leaves this out */
  gates?: readonly PlaceGate[];
  /** the water one goes into (the river, the moat): 1 for each cell of it, whose floor is the bed or the depth one swims at, and the height of the top of the water. a place that has none leaves this out */
  water?: Water;
  /** the edge of a floor is no wall here: the one who walks off it falls to the floor under it, unharmed (the burrow, whose stair has no rail). a place that leaves this out holds the walker at every edge but the bank of the water */
  /** (since 28.12.2026 this is so in every place, by the owner's rule that nothing unseen stops the hero: a place that leaves `drop` out lets the hero off its edges; `false` holds it) */
  drop?: boolean;
};

export type Water = { cells: Uint8Array; top: number };

/** the names of the grounds of the world outside; the ground that has none is the castle's */
export const GROUND_NAMES = ["village", "sandbox", "river", "camp", "dragons"] as const;
export type GroundName = (typeof GROUND_NAMES)[number];
export type Ground = { name: GroundName; zone: Zone };

/** how deep inside a doorway a walker's middle must be to go through it, how far the zone reaches into the wall, and how far from the edge of the doorway it may be */
const DOOR_DEPTH = 1.15;
const DOOR_WALL = 0.5;

/** the way a walker faces to look at a point from a place: 0 is toward +z, a quarter turn is toward +x */
export function yawTo(from: readonly [number, number, number], to: readonly [number, number, number]): number {
  return Math.atan2(to[0] - from[0], to[2] - from[2]);
}

/** the ground of a doorway in a wall of a room, from the middle of the doorway on the floor */
export function zoneOf(door: Pick<Door, "wall" | "at" | "size">): Zone {
  const [x, , z] = door.at;
  const half = door.size[0] / 2;
  switch (door.wall) {
    case "n":
      return { x0: x - half, x1: x + half, z0: z - DOOR_WALL, z1: z + DOOR_DEPTH };
    case "s":
      return { x0: x - half, x1: x + half, z0: z - DOOR_DEPTH, z1: z + DOOR_WALL };
    case "w":
      return { x0: x - DOOR_WALL, x1: x + DOOR_DEPTH, z0: z - half, z1: z + half };
    default:
      return { x0: x - DOOR_DEPTH, x1: x + DOOR_WALL, z0: z - half, z1: z + half };
  }
}

export const inZone = (zone: Zone, x: number, z: number): boolean => x >= zone.x0 && x <= zone.x1 && z >= zone.z0 && z <= zone.z1;

/** the layers shown for a state of the castle, as the list the kit's checks take */
export function layerList(layers: Layers): Layer[] {
  return (["always", "set", "finds"] as const).filter((l) => layers[l]);
}

/** a spawn that stands on the grid: the place the room names, or the nearest free one when the grid has made it taken */
export function spawnOn(cells: Cells, at: Vec3, look: Vec3): Spawn {
  const here: Stand = { x: at[0], z: at[2], floor: at[1] };
  const n = cellOf(cells, here.x, here.z);
  const free = n >= 0 && surfaceFrom(cells, n, here.floor) !== null;
  const put = free ? here : settle(cells, here.x, here.z, here.floor, EJECT_REACH) ?? here;
  return { ...put, yaw: yawTo(at, look) };
}

/** how clear of a doorway a place where one comes in is: a child put in a doorway goes through it at once, so it stands this far from the edge of every doorway */
const DOORWAY_MARGIN = 0.3;
const CLEAR_OF_DOOR = 6;
const SPAWN_CLEAR = 0.6;

const nearDoorway = (doors: readonly DoorSpot[], x: number, z: number, floor: number, margin: number): boolean =>
  doors.some((d) => Math.abs(d.floor - floor) <= 1 && x >= d.zone.x0 - margin && x <= d.zone.x1 + margin && z >= d.zone.z0 - margin && z <= d.zone.z1 + margin);

/**
 * the place where one comes in, moved out of the doorways of its place: the same place when it is clear of them, else the nearest free place that is, in the open (no taken cell within the
 * radius of the child) when there is one. the class this closes: a place of coming in that a state of the layers, a moved body or the world's own rule has put in a doorway
 */
export function outOfDoorways(cells: Cells, doors: readonly DoorSpot[], s: Spawn): Spawn {
  if (!nearDoorway(doors, s.x, s.z, s.floor, 0)) return s;
  let best: Spawn | null = null;
  let bestGap = Infinity;
  let bestOpen = false;
  const span = Math.ceil(CLEAR_OF_DOOR / CELL);
  const i0 = Math.floor((s.x - cells.x0) / CELL);
  const j0 = Math.floor((s.z - cells.z0) / CELL);
  for (let a = i0 - span; a <= i0 + span; a++) {
    for (let b = j0 - span; b <= j0 + span; b++) {
      if (a < 0 || b < 0 || a >= cells.w || b >= cells.h) continue;
      const m = b * cells.w + a;
      const x = centreX(cells, m);
      const z = centreZ(cells, m);
      const gap = Math.hypot(x - s.x, z - s.z);
      const floor = surfaceFrom(cells, m, s.floor);
      if (gap > CLEAR_OF_DOOR || floor === null || nearDoorway(doors, x, z, floor, DOORWAY_MARGIN)) continue;
      const open = takenNear(cells, [x, floor, z], SPAWN_CLEAR) === 0;
      if ((open === bestOpen && gap >= bestGap) || (!open && bestOpen)) continue;
      best = { x, z, floor, yaw: s.yaw };
      bestGap = gap;
      bestOpen = open;
    }
  }
  return best ?? s;
}

/**
 * the hero is taller than the band the kit's grid holds a walker to (kit/reach.ts: 0.3 to 1.8 above the floor): a thing that hangs between that band and the top of the hero's head (the
 * bowl of a brazier on its thin post, a low beam) would let the head pass through it. the cells such a thing is over are taken too, on the floor and on the deck, by the same rule of the
 * radius. the class this closes: the body of the hero in a solid above the band of the grid
 */
export function closeLow(cells: Cells, solids: readonly Solid[], radius: number, from: number = HIGH, to: number = STOP_HEIGHT): void {
  drain(closeLowSteps(cells, solids, radius, from, to));
}

/** `closeLow` in pieces (kit/reach.ts, `Steps`) */
export function* closeLowSteps(cells: Cells, solids: readonly Solid[], radius: number, from: number = HIGH, to: number = STOP_HEIGHT): Steps<void> {
  let done = 0;
  for (const s of solids) {
    const b = s.body;
    if (b.shape === "box" && b.step) continue;
    const [lo, hi, x0, x1, z0, z1] = b.shape === "box" ? [b.min[1], b.max[1], b.min[0], b.max[0], b.min[2], b.max[2]] : [b.at[1], b.at[1] + b.height, b.at[0] - b.radius, b.at[0] + b.radius, b.at[2] - b.radius, b.at[2] + b.radius];
    const i0 = Math.max(0, Math.floor((x0 - radius - cells.x0) / CELL));
    const i1 = Math.min(cells.w - 1, Math.ceil((x1 + radius - cells.x0) / CELL));
    const j0 = Math.max(0, Math.floor((z0 - radius - cells.z0) / CELL));
    const j1 = Math.min(cells.h - 1, Math.ceil((z1 + radius - cells.z0) / CELL));
    done += Math.max(0, (i1 - i0 + 1) * (j1 - j0 + 1));
    if (done >= SLICE_CELLS) {
      done = 0;
      yield;
    }
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const x = cells.x0 + (i + 1 / 2) * CELL;
        const z = cells.z0 + (j + 1 / 2) * CELL;
        const d = b.shape === "box" ? gapOf(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) : Math.max(0, Math.hypot(x - b.at[0], z - b.at[2]) - b.radius);
        if (d >= radius) continue;
        const n = j * cells.w + i;
        const ground = cells.floor[n];
        if (hi > ground + from && lo < ground + to) cells.taken[n] = 1;
        const top = cells.deck[n];
        if (top > 0 && hi > top + from && lo < top + to) cells.deckTaken[n] = 1;
      }
    }
  }
}

const EDGE = 0.02;
/** how far outside a thing the middle of a cell may be for the cell to be of the thing's top: half a cell, so a thing a cell wide always has a row of cells */
const COVER = CELL / 2 - 1e-6;

/**
 * what the walk knows of the heights of a place beside its floors, for the jump: `perch` is the top of a thing (with room for the hero
 * over it) in the cells the thing takes, 0 where there is none: a hero in the air whose feet are above it goes over it and stands on it. `roof` is the height of the lowest thing over the
 * floor of a cell above the hero's head, Infinity where there is none: a jump is stopped under it.
 */
export type Heights = { perch: Float32Array; roof: Float32Array };

export function heightsOf(cells: Cells, solids: readonly Solid[], radius: number, onFloor: (x: number, z: number) => boolean): Heights {
  return drain(heightsSteps(cells, solids, radius, onFloor));
}

/** `heightsOf` in pieces (kit/reach.ts, `Steps`): the very same heights */
export function* heightsSteps(cells: Cells, solids: readonly Solid[], radius: number, onFloor: (x: number, z: number) => boolean): Steps<Heights> {
  const size = cells.w * cells.h;
  const perch = new Float32Array(size);
  const roof = new Float32Array(size).fill(Infinity);
  /** each cell within the radius of a solid is told to `each`; the answer is how many cells were looked at */
  const over = (s: Solid, each: (n: number, lo: number, hi: number) => void, reach: number): number => {
    const b = s.body;
    if (b.shape === "box" && b.step) return 0;
    const [lo, hi, x0, x1, z0, z1] = b.shape === "box" ? [b.min[1], b.max[1], b.min[0], b.max[0], b.min[2], b.max[2]] : [b.at[1], b.at[1] + b.height, b.at[0] - b.radius, b.at[0] + b.radius, b.at[2] - b.radius, b.at[2] + b.radius];
    const i0 = Math.max(0, Math.floor((x0 - radius - cells.x0) / CELL));
    const i1 = Math.min(cells.w - 1, Math.ceil((x1 + radius - cells.x0) / CELL));
    const j0 = Math.max(0, Math.floor((z0 - radius - cells.z0) / CELL));
    const j1 = Math.min(cells.h - 1, Math.ceil((z1 + radius - cells.z0) / CELL));
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const x = cells.x0 + (i + 1 / 2) * CELL;
        const z = cells.z0 + (j + 1 / 2) * CELL;
        const d = b.shape === "box" ? gapOf(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) : Math.max(0, Math.hypot(x - b.at[0], z - b.at[2]) - b.radius);
        if (d < reach) each(j * cells.w + i, lo, hi);
      }
    }
    return Math.max(0, (i1 - i0 + 1) * (j1 - j0 + 1));
  };
  // (the owner's rule of 27.12.2026: what is seen is stood on, and nothing unseen stops the hero. the top of every thing is a perch in the cells the thing itself covers, however high it
  // is: the jump decides whether it is come to (walker.ts, `restIn`). a taller thing beside it takes only its own cells, so a ledge that stands out of a wall or of a trunk is jumped onto)
  // (round a thing, as far as the hero is wide, its top goes on: the hero stands on the edge of a rim with half of itself over the air, and from there steps off onto the free floor
  // beyond. without that ring the cells round a thing were neither its top nor free floor, and one who stood on a rim could not leave it. where a cell is covered by one thing and only
  // near another, it is of the top of the one that covers it)
  // (things stand over things: the crown of a tower hangs high over a hedge, a wall is a pile of blocks. the top of a cell is therefore not the highest thing over it but the lowest
  // top one can stand on: the things over a cell are joined into piles that touch, and the top of the lowest pile with the hero's height free over it is the cell's)
  const covers = new Map<number, number[]>();
  const nears = new Map<number, number[]>();
  const keep = (into: Map<number, number[]>, n: number, lo: number, hi: number): void => {
    const list = into.get(n);
    if (list) list.push(lo, hi);
    else into.set(n, [lo, hi]);
  };
  const first = (n: number, lo: number, hi: number): void => keep(covers, n, lo, hi);
  const round = (n: number, lo: number, hi: number): void => {
    keep(nears, n, lo, hi);
    if (lo >= cells.floor[n] + STOP_HEIGHT) roof[n] = Math.min(roof[n], lo);
  };
  /** the tops of the piles of a list of things (pairs of a low and a high), from the lowest */
  const tops = (list: readonly number[]): number[] => {
    const spans: [number, number][] = [];
    for (let k = 0; k < list.length; k += 2) spans.push([list[k], list[k + 1]]);
    spans.sort((a, b) => a[0] - b[0]);
    const out: number[] = [];
    let high = -Infinity;
    for (const [lo, hi] of spans) {
      if (lo > high + EDGE && high > -Infinity) out.push(high);
      high = lo > high + EDGE ? hi : Math.max(high, hi);
    }
    if (high > -Infinity) out.push(high);
    return out;
  };
  /**
   * the top of a cell: the lowest top, of the piles that cover the cell and of the piles of all that is near it, that is over the floor and has the hero's height free over it. free: no
   * thing that covers the cell is in that height, and nothing near hangs into it from above. (a ledge that stands out of a wall is a pile of its own among those that cover its cells,
   * so it is stood on though the wall is beside it; a hedge under the crown of a tower is the lowest pile near its ring.) 0 when there is none
   */
  const lowest = (cover: readonly number[] | undefined, all: readonly number[], ground: number): number => {
    const candidates = [...(cover ? tops(cover) : []), ...tops(all)].sort((a, b) => a - b);
    for (const top of candidates) {
      if (top <= ground + LOW) continue;
      let free = true;
      for (let k = 0; cover && k < cover.length && free; k += 2) if (cover[k] < top + STOP_HEIGHT && cover[k + 1] > top + EDGE) free = false;
      for (let k = 0; k < all.length && free; k += 2) if (all[k] > top + EDGE && all[k] < top + STOP_HEIGHT) free = false;
      if (free) return top;
    }
    return 0;
  };
  let done = 0;
  for (const [each, reach] of [[first, COVER], [round, radius]] as const) {
    for (const s of solids) {
      // a cell here is told through a call, some twice as long as a cell of the grid's own making: it counts twice
      done += over(s, each, reach) * 2;
      if (done >= SLICE_CELLS) {
        done = 0;
        yield;
      }
    }
  }
  // a perch needs room for the hero over it, and floor under the thing (nothing is stood on outside the place)
  for (const [n, all] of nears) {
    if (!onFloor(centreX(cells, n), centreZ(cells, n))) continue;
    perch[n] = lowest(covers.get(n), all, cells.floor[n]);
    if (++done >= SLICE_CELLS) {
      done = 0;
      yield;
    }
  }
  return { perch, roof };
}

/** the place of the walk a door or a link leads to: a room, or the world for the outside */
const toPlace = (to: RoomId | "outside"): PlaceId => (to === "outside" ? "world" : to);

/** the walking place of a room: its grid with the layers that are shown, the doors with what each is for the state, the places one comes in */
export function roomPlace(module: RoomModule, layers: readonly Layer[], state: CastleState, radius: number = RADIUS): Place {
  const data: RoomData = module.data;
  // only what is drawn stops the hero: the seal of a door that was unsealed is gone (and so are its leaf, its chains and its candlesticks), and what stands in an open doorway is not
  // there while the door is sealed (kit/realize.ts shows the parts `seal.<door>` and `open.<door>` by the same rule). the class this closes: the body of a thing that is not drawn
  // the link of a sign has no doorway: what is drawn with the sign (the pedestal and the statuette, `open.<link>`) is there while the room it leads to is open
  const shut = new Map(shutWays(data, state, settingOf(state, data).sealed));
  const hidden = (part: string): boolean => {
    const [kind, door] = [part.slice(0, part.indexOf(".")), part.slice(part.indexOf(".") + 1)];
    const isSealed = shut.get(door as DoorId);
    if (isSealed === undefined || (kind !== "seal" && kind !== "open")) return false;
    return kind === "seal" ? !isSealed : isSealed;
  };
  const solids: Solid[] = solidsShown(recordRoom(module).items, layers).filter((s) => !hidden(s.part));
  const onFloor = onFloorOf(data);
  const cells = cellsOf([data.grid.w / 2, data.grid.h / 2], solids, radius, onFloor);
  closeLow(cells, solids, radius);
  const doors: DoorSpot[] = data.doors.map((d) => ({ id: d.id, to: toPlace(d.to), at: d.at, zone: zoneOf(d), floor: d.at[1], state: doorState(d, state), ...(d.picture ? { picture: d.picture } : {}) }));
  return {
    id: data.id,
    cells,
    radius,
    shell: { inside: onFloor, top: data.grid.wallHeight < OPEN_BELOW ? Infinity : data.grid.wallHeight - CAMERA_UNDER_TOP },
    heights: heightsOf(cells, solids, radius, onFloor),
    spawns: Object.fromEntries(Object.entries(data.spawn).map(([door, s]) => [door, outOfDoorways(cells, doors, spawnOn(cells, s.at, s.look))])),
    doors,
    seats: data.seats.filter((s) => layers.includes(s.layer)),
    chests: data.chests,
    finds: data.finds.filter((f) => layers.includes(f.layer)),
    // a sign is there with the room its link leads to: before that room is built the place of the sign is bare
    signs: (data.signs ?? []).filter((sign) => !shut.get(sign.door)).map((sign): PlaceSign => ({ ...sign, to: toPlace(signLeadsTo(sign, data.id)) })),
    solids,
  };
}

/** the layers a room shows in a state of the castle's progress: what is there at once, what the chest gave, what was found */
export function layersFor(data: RoomData, state: CastleState): Layer[] {
  return layerList(settingOf(state, data).layers);
}
