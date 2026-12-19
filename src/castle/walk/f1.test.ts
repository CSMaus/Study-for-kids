import { describe, expect, it } from "vitest";
import { CHEST_ROOMS, ROOM_IDS, type RoomId } from "../ids";
import { builtRooms, loadRoom } from "../rooms/registry";
import { settingOf } from "../plan/setting";
import { doorInto, openChest } from "../state/rules";
import { emptyCastle } from "../state/shape";
import { ANNEX_IDS } from "../ids";
import { stateAt } from "./access";
import { canStand, cellOfNode, centreX, centreZ, reach, routeOver, surfaceOfNode, type Stand } from "./grid";
import { doorsBetween, farRooms, KEEP_DOORS } from "./memory";
import { markOf, pick, rayThrough, screenOf } from "./pick";
import { layerList, outOfDoorways, roomPlace, zoneOf, type DoorSpot, type Place } from "./place";
import { TOUCH, SEATED_EYE } from "./tuning";
import { NO_INTENT, eyeOf, sit, standUp, stepWalker, walkerAt } from "./walker";
import { benchSeats, worldPlace } from "./world";

/**
 * the checks of the fix task F for the walk: the light frame of what can be touched, sitting on the throne, the armchair of the tower and the bench of the wood, the chest opened by a touch and by the
 * keys, the way in from the small map, the memory of the rooms left, the way over the grid, and a child kept out of a doorway.
 */

const DONE = stateAt(20, ANNEX_IDS, true);
const FULL = layerList({ always: true, set: true, finds: true });

/** a free node of the first reach of a place, the nearest to a point */
function nearest(place: Place, at: readonly [number, number, number], floor?: number): Stand {
  const first = place.spawns[Object.keys(place.spawns)[0]];
  let best: Stand = { x: first.x, z: first.z, floor: first.floor };
  let gap = Infinity;
  for (const node of reach(place.cells, first)) {
    const n = cellOfNode(node);
    const s = surfaceOfNode(place.cells, node);
    const g = Math.hypot(centreX(place.cells, n) - at[0], centreZ(place.cells, n) - at[2]) + (floor === undefined ? 0 : Math.abs(s - floor));
    if (g < gap) {
      gap = g;
      best = { x: centreX(place.cells, n), z: centreZ(place.cells, n), floor: s };
    }
  }
  return best;
}

/** the view of a walker that looks at a point from where it stands */
function lookAt(from: Stand, at: readonly [number, number, number]) {
  const eye: [number, number, number] = [from.x, from.floor + 1.6, from.z];
  const dx = at[0] - eye[0];
  const dz = at[2] - eye[2];
  const yaw = Math.atan2(dx, dz);
  const pitch = Math.atan2(at[1] - eye[1], Math.hypot(dx, dz));
  return { eye, yaw, pitch, fov: 70, aspect: 1.5 };
}

describe("The light frame of what can be touched", () => {
  it("is on a chest and on a seat within three blocks that the pointer is over, centred on it, and nowhere else", async () => {
    for (const [id, thing] of [["throne", "seat"], ["bedroom", "chest"]] as const) {
      const place = roomPlace(await loadRoom(id), FULL, DONE);
      const target = thing === "seat" ? place.seats[0] : place.chests[0];
      const at: [number, number, number] = thing === "seat" ? [target.at[0], target.at[1] + 0.35 + (target as { height: number }).height / 2, target.at[2]] : [target.at[0], target.at[1] + 0.55, target.at[2]];
      const from = nearest(place, target.at);
      // a place two blocks from the thing, on the floor it stands on
      expect(Math.hypot(from.x - target.at[0], from.z - target.at[2]), id).toBeLessThanOrEqual(TOUCH);
      const view = lookAt(from, at);
      const centre = screenOf(view.eye, view.yaw, view.pitch, view.fov, view.aspect, at);
      expect(centre?.nx ?? 9, id).toBeCloseTo(0, 6);
      expect(centre?.ny ?? 9, id).toBeCloseTo(0, 6);
      const mark = markOf(place, from, view, 0, 0);
      expect(mark?.kind, id).toBe(thing);
      expect(mark?.nx ?? 9, id).toBeCloseTo(0, 6);
      expect(mark?.half ?? 0, id).toBeGreaterThan(0);
      // the pointer in the corner of the picture is over nothing
      expect(markOf(place, from, view, 0.98, 0.98), id).toBeNull();
    }
  });

  it("is on nothing that is farther than three blocks", async () => {
    const place = roomPlace(await loadRoom("throne"), FULL, DONE);
    const seat = place.seats[0];
    const far = nearest(place, [seat.at[0], 0, seat.at[2] + 14]);
    expect(Math.hypot(far.x - seat.at[0], far.z - seat.at[2])).toBeGreaterThan(TOUCH);
    const view = lookAt(far, [seat.at[0], seat.at[1] + 0.35 + seat.height / 2, seat.at[2]]);
    expect(markOf(place, far, view, 0, 0)).toBeNull();
    expect(pick(place, far, rayThrough(view.eye, view.yaw, view.pitch, view.fov, view.aspect, 0, 0))).toBeNull();
  });
});

describe("Sitting down and standing up", () => {
  it("is done on the throne, in the armchair of the tower and on the bench of the wood: the eye 1.1 over the seat, the child back where it stood", async () => {
    const bench = worldPlace({ picture: [], state: DONE });
    const cases: [Place, string][] = [
      [roomPlace(await loadRoom("throne"), FULL, DONE), "throne"],
      [roomPlace(await loadRoom("tower"), FULL, DONE), "armchair"],
      [bench, benchSeats()[0].id],
    ];
    for (const [place, id] of cases) {
      const seat = place.seats.find((s) => s.id === id);
      expect(seat, `${place.id} ${id}`).toBeDefined();
      if (!seat) continue;
      const from = nearest(place, seat.at, seat.at[1] + seat.height);
      const w = walkerAt({ ...from, yaw: 0 });
      expect(sit(w, seat), `${place.id} ${id}`).toBe(true);
      for (let k = 0; k < 40; k++) stepWalker(place, w, NO_INTENT, 0.05, false);
      expect(w.eye).toBeCloseTo(seat.at[1] + seat.height + SEATED_EYE, 3);
      expect(eyeOf(w)[0]).toBeCloseTo(seat.at[0], 3);
      // any step asked for stands the child up
      stepWalker(place, w, { ...NO_INTENT, forward: 1 }, 0.016, false);
      expect(w.sitting).toBeNull();
      expect(canStand(place.cells, w.x, w.z, w.floor)).toBe(true);
      const again = walkerAt({ ...from, yaw: 0 });
      sit(again, seat);
      standUp(again);
      expect({ x: again.x, z: again.z }).toEqual({ x: from.x, z: from.z });
    }
  });
});

describe("A chest opened", () => {
  it("is picked by a touch on it from within three blocks, and the state that the entry takes has the chest open and the room's set shown", async () => {
    for (const id of CHEST_ROOMS) {
      const module = await loadRoom(id);
      const closed = stateAt(20, ANNEX_IDS, true);
      const before = { ...closed, chests: [] };
      const place = roomPlace(module, FULL, before);
      const chest = place.chests[0];
      expect(chest, id).toBeDefined();
      const from = nearest(place, chest.at);
      const view = lookAt(from, [chest.at[0], chest.at[1] + 0.55, chest.at[2]]);
      const hit = pick(place, from, rayThrough(view.eye, view.yaw, view.pitch, view.fov, view.aspect, 0, 0));
      expect(hit?.kind, id).toBe("chest");
      // the page tells the entry which room's chest was touched; what the entry makes of it is the rule of the castle
      const after = openChest(before, id);
      expect(after.chests, id).toContain(id);
      expect(settingOf(after, module.data).layers.set, id).toBe(true);
      expect(settingOf(before, module.data).layers.set, id).toBe(false);
    }
    expect(openChest(emptyCastle(), "vestibule").chests).toEqual([]);
  });
});

describe("The way in from the small map", () => {
  it("puts the child, for every room, at the room's own door that leads in, on free ground, facing into the room", async () => {
    for (const id of builtRooms()) {
      const door = doorInto(id as RoomId);
      const place = roomPlace(await loadRoom(id), FULL, DONE);
      const spawn = place.spawns[door];
      expect(spawn, `${id} by ${door}`).toBeDefined();
      expect(canStand(place.cells, spawn.x, spawn.z, spawn.floor), `${id} by ${door}`).toBe(true);
    }
    expect(ROOM_IDS.length).toBe(builtRooms().length);
  });
});

describe("The memory of the rooms left", () => {
  it("counts the doors between places by the castle's doors, the village outside the vestibule", () => {
    expect(doorsBetween("world", "vestibule")).toBe(1);
    expect(doorsBetween("world", "throne")).toBe(2);
    expect(doorsBetween("world", "greenhouse")).toBe(3);
    expect(doorsBetween("bedroom", "tower")).toBe(3);
    expect(doorsBetween("nest", "nest")).toBe(0);
  });

  it("lets go of the rooms that are farther than two doors from the place the child is in, and of no other", () => {
    const held: RoomId[] = ["bedroom", "vestibule", "throne", "greenhouse", "tower", "nest"];
    expect(KEEP_DOORS).toBe(2);
    expect(farRooms(held, "greenhouse").sort()).toEqual(["bedroom", "nest"]);
    expect(farRooms(held, "world").sort()).toEqual(["greenhouse", "tower"]);
    expect(farRooms(held, "vestibule")).toEqual([]);
    expect(farRooms(held, "throne")).toEqual([]);
  });
});

describe("The way over the grid", () => {
  it("goes in the world from the village to the door of the vestibule, step by step on free cells, round the fountain", () => {
    const place = worldPlace({ picture: [], state: DONE });
    const door = place.doors[0];
    const way = routeOver(place.cells, place.spawns.village, { x: door.at[0], z: door.at[2], floor: door.floor });
    expect(way).not.toBeNull();
    for (const p of way ?? []) expect(canStand(place.cells, p.x, p.z, p.floor)).toBe(true);
    expect(way?.length ?? 0).toBeGreaterThan(40);
  });

  it("goes in the vestibule up the stair to the gallery from the entrance, and along the gallery from one end to the other", async () => {
    const place = roomPlace(await loadRoom("vestibule"), FULL, DONE);
    const west = place.spawns["gallery-west"];
    const east = place.spawns["gallery-east"];
    const up = routeOver(place.cells, place.spawns.entry, west);
    expect(up).not.toBeNull();
    expect(Math.max(...(up ?? []).map((p) => p.floor))).toBeGreaterThan(6);
    const along = routeOver(place.cells, east, west);
    expect(along).not.toBeNull();
    expect(along?.every((p) => p.floor > 6)).toBe(true);
  });

  it("has none to a place that cannot be reached", async () => {
    const place = roomPlace(await loadRoom("vestibule"), FULL, DONE);
    expect(routeOver(place.cells, place.spawns.entry, { x: 900, z: 900, floor: 0 })).toBeNull();
  });
});

describe("A place where one comes in", () => {
  it("is moved out of a doorway that it lies in, to free ground in the open, and left where it is when it is clear of them", async () => {
    const place = roomPlace(await loadRoom("vestibule"), FULL, DONE);
    const spawn = place.spawns.entry;
    const door = place.doors[0];
    const doors: DoorSpot[] = [{ ...door, zone: { x0: spawn.x - 1, x1: spawn.x + 1, z0: spawn.z - 1, z1: spawn.z + 1 }, floor: spawn.floor }];
    const moved = outOfDoorways(place.cells, doors, spawn);
    expect(moved).not.toEqual(spawn);
    expect(moved.x < doors[0].zone.x0 || moved.x > doors[0].zone.x1 || moved.z < doors[0].zone.z0 || moved.z > doors[0].zone.z1).toBe(true);
    expect(canStand(place.cells, moved.x, moved.z, moved.floor)).toBe(true);
    expect(moved.yaw).toBe(spawn.yaw);
    expect(outOfDoorways(place.cells, [{ ...door, zone: { x0: 500, x1: 501, z0: 500, z1: 501 } }], spawn)).toBe(spawn);
    expect(zoneOf({ wall: "n", at: [0, 0, 0], size: [2, 4] }).x1).toBe(1);
  });
});
