import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import { BURROW_IDS, BURROW_WAY } from "../burrow/ids";
import { BANK, EDGE, HALL, PLATFORM, PLATFORM_TOP, RIVER, RIVER_ZONE, SHOAL, STAIR, data, groundAt } from "../burrow/hall/data";
import { place as hall } from "../burrow/hall";
import { ROOM_IDS } from "../ids";
import { STEP_MOST } from "../kit/reach";
import { ROOM_DATA, builtRooms } from "../rooms/registry";
import { UP_LINE, burrowPlace } from "./burrow";
import { canStand, cellOf, centreX, centreZ, reach, cellOfNode } from "./grid";
import { doorsBetween } from "./memory";
import { inZone, type Place } from "./place";
import { advance, createSession, doorAt, goBy, goTo } from "./session";
import { SWIM_SINK } from "./tuning";
import { NO_INTENT, inWater, swims, type Intent, type WalkEvent } from "./walker";

/**
 * the hall of the burrow under the old stump as a place of the walk (.local/labyrinth/v2/pieces/02-descent.md, step 1: the way works): its three floors and its river are what its numbers
 * say, the one who comes in stands on the platform looking north, the stair is walked down and fallen off unharmed, the river is gone into and left by the shoal, and nowhere is a trap.
 * the burrow is no room of the castle: its name is in no list of the castle's.
 */

const STEP = 1 / 60;
const [SOUTH, EAST, NORTH] = [0, Math.PI / 2, Math.PI];
const place = burrowPlace(hall);
const c = place.cells;
const spawn = place.spawns[BURROW_WAY];
const SWIM = RIVER.top - SWIM_SINK;

/** the walk goes on for some seconds with the hero looking one way and asked to go forward */
function go(s: ReturnType<typeof createSession>, yaw: number, seconds: number, intent: Partial<Intent> = { forward: 1 }): WalkEvent[] {
  s.walker.yaw = yaw;
  const heard: WalkEvent[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    advance(s, { ...NO_INTENT, ...intent }, STEP, false);
    heard.push(...s.events.splice(0));
  }
  return heard;
}
const putAt = (s: ReturnType<typeof createSession>, x: number, z: number, floor: number): void => {
  expect(canStand(s.place.cells, x, z, floor), `stands at ${x}; ${z} on ${floor}`).toBe(true);
  Object.assign(s.walker, { x, z, floor, eye: floor + 1.8, lift: 0, rise: 0, perched: false });
};

describe("The names of the burrow", () => {
  it("are a list of their own: no room of the castle has one, and the list of rooms made from the folders has no place of the burrow", () => {
    for (const id of BURROW_IDS) {
      expect((ROOM_IDS as readonly string[]).includes(id), id).toBe(false);
      expect((ROOM_DATA as Record<string, unknown>)[id], id).toBeUndefined();
      expect((builtRooms() as string[]).includes(id), id).toBe(false);
    }
  });

  it("is one way from the world for the memory of the walk, and has the lines of its keys and its name in four languages, with no long dash", () => {
    expect(doorsBetween("world", "hall")).toBe(1);
    for (const lang of ["ru", "en", "fr", "ko"] as const) {
      for (const id of ["walk.stump.down", UP_LINE, "walk.ground.burrow"]) {
        const line = textsOf("castle/walk", lang)?.lines[id]?.trim();
        expect(line, `${lang} ${id}`).toBeTruthy();
        expect(/[–—]/.test(line ?? ""), `${lang} ${id}`).toBe(false);
      }
    }
    expect(textsOf("castle/walk", "ru")?.lines["walk.stump.down"]).toBe("Спуститься");
    expect(textsOf("castle/walk", "ru")?.lines[UP_LINE]).toBe("Подняться");
    expect(textsOf("castle/walk", "ru")?.lines["walk.ground.burrow"]).toBe("Нора");
  });
});

describe("The hall of the burrow as a place of the walk", () => {
  it("is 30 by 26 under a vault of 14 (5 over the platform), with the near bank a block up, the platform of 6 by 5 8 over it, and the river 14 across with its top 2 under the far floor", () => {
    expect([HALL.w, HALL.h, HALL.vault]).toEqual([30, 26, 14]);
    expect([data.grid.w, data.grid.h, data.grid.wallHeight]).toEqual([30, 26, 14]);
    expect(HALL.vault - PLATFORM_TOP).toBeGreaterThanOrEqual(5);
    expect([BANK.depth, BANK.top, PLATFORM.wide, PLATFORM.deep, PLATFORM_TOP - BANK.top]).toEqual([4, 1, 6, 5, 8]);
    expect([RIVER_ZONE.z1 - RIVER_ZONE.z0, RIVER.top, STAIR.rises, STAIR.rise, STAIR.wide]).toEqual([14, -2, 16, 0.5, 2]);
    expect([SHOAL.long, SHOAL.across]).toEqual([6, 4]);
    // the far bank, the near bank, the platform, the head and the foot of the stair, the river
    expect(groundAt(0, EDGE.north + 4)).toBe(0);
    expect(groundAt(0, EDGE.south - 3.5)).toBe(1);
    expect(groundAt(EDGE.west + 1, EDGE.south - 1)).toBe(9);
    expect(groundAt(EDGE.west + 6.5, EDGE.south - 1)).toBe(8.5);
    expect(groundAt(EDGE.west + 20.5, EDGE.south - 1)).toBe(1.5);
    expect(groundAt(EDGE.west + 21.5, EDGE.south - 1)).toBe(1);
    expect(groundAt(0, 0)).toBe(RIVER.bed);
  });

  it("has the floor its numbers say in every cell: the ground where it is dry, the depth one swims at in the river, and the water exactly where the floor is under its top", () => {
    let wet = 0;
    for (let n = 0; n < c.floor.length; n++) {
      const ground = groundAt(centreX(c, n), centreZ(c, n));
      const want = Math.max(ground, SWIM);
      expect(Math.abs(c.floor[n] - (ground < 0 ? want : ground)), `cell ${centreX(c, n)}; ${centreZ(c, n)}`).toBeLessThan(1e-5);
      expect(place.water?.cells[n], `cell ${centreX(c, n)}; ${centreZ(c, n)}`).toBe(c.floor[n] < RIVER.top ? 1 : 0);
      wet += place.water?.cells[n] ?? 0;
    }
    expect(place.water?.top).toBe(RIVER.top);
    // the river less the dry steps out of it
    expect(wet).toBeGreaterThan(HALL.w * RIVER.width * 16 * 0.95);
  });

  it("brings the one who comes down onto the corner of the platform nearest the hall, looking north-east into it, clear of the root, with the platform behind for the camera", () => {
    expect(spawn).toMatchObject({ floor: PLATFORM_TOP });
    expect(spawn.yaw).toBeGreaterThan(EAST);
    expect(spawn.yaw).toBeLessThan(NORTH);
    // five blocks behind the hero, against its look, is still over the platform
    const [bx, bz] = [spawn.x - Math.sin(spawn.yaw) * 5, spawn.z - Math.cos(spawn.yaw) * 5];
    expect(groundAt(bx, bz)).toBe(PLATFORM_TOP);
    // and down, over the river: the first view is the whole hall
    expect(spawn.pitch).toBeLessThan(-0.3);
    expect(createSession(place, BURROW_WAY).walker.pitch).toBe(spawn.pitch);
    expect(spawn.x).toBeLessThan(EDGE.west + PLATFORM.wide);
    expect(spawn.z).toBeGreaterThan(EDGE.south - PLATFORM.deep);
    expect(canStand(c, spawn.x, spawn.z, spawn.floor)).toBe(true);
    expect(doorAt(place, spawn)).toBeNull();
  });

  it("has one door, the root on the platform: open, gone by with the key, with its own line, leading up to the world; the key takes one by it", () => {
    expect(place.doors).toHaveLength(1);
    const root = place.doors[0];
    expect(root).toMatchObject({ id: BURROW_WAY, to: "world", state: "open", key: true, say: UP_LINE, floor: PLATFORM_TOP });
    const s = createSession(place, BURROW_WAY);
    // walked to on foot from where one comes in
    const seen = reach(c, spawn);
    expect([...seen].some((node) => inZone(root.zone, centreX(c, cellOfNode(node)), centreZ(c, cellOfNode(node))))).toBe(true);
    putAt(s, root.zone.x1 - 0.4, root.zone.z0 + 0.4, PLATFORM_TOP);
    // standing in its ground does not take one up; the key does
    go(s, SOUTH, 0.5, {});
    expect(s.phase).toBe("walk");
    expect(goBy(s, BURROW_WAY, false)).toBe(true);
    expect(s.going).toEqual({ to: "world", door: BURROW_WAY });
  });

  it("is gone down into from the world by the way of the stump, which is no door of the grid", () => {
    const s = createSession(place, BURROW_WAY);
    expect(goTo(s, "hall", BURROW_WAY, false)).toBe(true);
    expect(s.going).toEqual({ to: "hall", door: BURROW_WAY });
    expect(s.cover).toBe(false);
    // not twice
    expect(goTo(s, "hall", BURROW_WAY, false)).toBe(false);
  });

  it("is walked from the platform down the stair to the near bank on foot, a step of half a block at a time", () => {
    const seen = reach(c, spawn);
    const stood = (x: number, z: number): boolean => [...seen].some((node) => cellOfNode(node) === cellOf(c, x, z));
    expect(stood(EDGE.west + 6.5, EDGE.south - 1)).toBe(true);
    expect(stood(EDGE.west + 20.5, EDGE.south - 1)).toBe(true);
    expect(stood(0, EDGE.south - 3.5)).toBe(true);
    expect(stood(EDGE.east - 1, EDGE.south - 3.5)).toBe(true);
    // with the keys: east along the south wall, from the head of the stair
    const s = createSession(place, BURROW_WAY);
    putAt(s, EDGE.west + 3.5, EDGE.south - 1, PLATFORM_TOP);
    go(s, EAST, 6);
    expect(s.walker.floor).toBe(BANK.top);
    expect(s.walker.x).toBeGreaterThan(EDGE.west + PLATFORM.wide + STAIR.rises - 1);
    expect(s.rescued).toBe(0);
  });

  it("lets the one who walks off the side of the stair fall to the bank, unharmed; a place whose edges are walls holds the same step", () => {
    const s = createSession(place, BURROW_WAY);
    putAt(s, EDGE.west + 10.5, EDGE.south - 1.5, 6.5);
    const heard = go(s, NORTH, 0.15);
    expect(s.walker.z).toBeLessThan(EDGE.south - STAIR.wide);
    expect(s.walker.floor).toBe(BANK.top);
    expect(s.walker.lift).toBeGreaterThan(4);
    heard.push(...go(s, NORTH, 1.2, {}));
    expect(s.walker.lift).toBe(0);
    expect(heard.some((e) => e.type === "land")).toBe(true);
    expect(s.rescued).toBe(0);
    // the hero walks on after the fall
    const z = s.walker.z;
    go(s, EAST, 0.5);
    expect(s.walker.x).toBeGreaterThan(EDGE.west + 11);
    expect(s.walker.z).toBeCloseTo(z, 1);
    // off the east side of the platform too, from 8 blocks up onto the bank
    putAt(s, EDGE.west + PLATFORM.wide - 0.3, EDGE.south - 3.5, PLATFORM_TOP);
    go(s, EAST, 0.15);
    go(s, EAST, 1.5, {});
    expect([s.walker.floor, s.walker.lift]).toEqual([BANK.top, 0]);
    // and off its north side, which hangs over the river, into the water
    putAt(s, EDGE.west + 2, EDGE.south - PLATFORM.deep + 0.3, PLATFORM_TOP);
    go(s, NORTH, 0.15);
    go(s, NORTH, 1.5, {});
    expect(inWater(place, s.walker)).toBe(true);
    expect(s.rescued).toBe(0);
    // without `drop` the edge is a wall
    const walled: Place = { ...place, drop: undefined };
    const held = createSession(walled, BURROW_WAY);
    putAt(held, EDGE.west + 10.5, EDGE.south - 1.5, 6.5);
    go(held, NORTH, 1);
    expect(held.walker.floor).toBe(6.5);
    expect(held.walker.z).toBeGreaterThan(EDGE.south - STAIR.wide);
  });

  it("lets one walk off the bank into the river and swim, and walk out of it by the shoal at the east wall and its steps, with no jump", () => {
    const s = createSession(place, BURROW_WAY);
    putAt(s, 2, RIVER_ZONE.z1 + 0.6, BANK.top);
    go(s, NORTH, 1.2);
    go(s, NORTH, 0.8, {});
    expect(inWater(place, s.walker)).toBe(true);
    expect(swims(place, s.walker)).toBe(true);
    expect(s.walker.floor).toBeCloseTo(SWIM, 5);
    // the banks are too high to be jumped onto out of the deep: the far bank is not come to yet (the bridge is a later piece)
    go(s, NORTH, 8, { forward: 1, jump: true });
    expect(inWater(place, s.walker) || s.walker.lift > 0).toBe(true);
    expect(s.walker.floor).toBeLessThan(RIVER.top);
    // east to the wall, then south: the rim, the shoal, the steps, the bank
    go(s, EAST, 12);
    go(s, SOUTH, 9);
    go(s, EAST, 3);
    go(s, SOUTH, 4);
    expect(s.walker.floor).toBe(BANK.top);
    expect(s.walker.z).toBeGreaterThan(RIVER_ZONE.z1);
    expect(s.rescued).toBe(0);
  });

  it("has no trap: from every cell one can come to (walking, stepping up half a block, falling off an edge), there is a way back to where one comes in", () => {
    const free = (n: number): boolean => c.taken[n] === 0;
    const next = (n: number): number[] => {
      const [i, j] = [n % c.w, Math.floor(n / c.w)];
      const out: number[] = [];
      if (i > 0) out.push(n - 1);
      if (i < c.w - 1) out.push(n + 1);
      if (j > 0) out.push(n - c.w);
      if (j < c.h - 1) out.push(n + c.w);
      return out.filter(free);
    };
    /** the cells come to from a cell, by ways that go as `ok(from, to)` allows */
    const flood = (from: number, ok: (a: number, b: number) => boolean): Set<number> => {
      const seen = new Set([from]);
      const queue = [from];
      for (let k = 0; k < queue.length; k++) for (const m of next(queue[k])) if (!seen.has(m) && ok(queue[k], m)) {
        seen.add(m);
        queue.push(m);
      }
      return seen;
    };
    const up = (a: number, b: number): boolean => c.floor[b] - c.floor[a] <= STEP_MOST + 1e-6;
    const home = cellOf(c, spawn.x, spawn.z);
    const come = flood(home, up);
    const back = flood(home, (a, b) => up(b, a));
    const caught = [...come].filter((n) => !back.has(n));
    expect(caught.map((n) => `${centreX(c, n)};${centreZ(c, n)}`).slice(0, 5)).toEqual([]);
    // what one comes to: the platform, the bank, the river and its shoal; not the far bank
    expect(come.has(cellOf(c, 0, 0))).toBe(true);
    expect(come.has(cellOf(c, EDGE.east - 1, RIVER_ZONE.z1 - 1))).toBe(true);
    expect(come.has(cellOf(c, 0, EDGE.north + 4))).toBe(false);
    expect(come.size).toBeGreaterThan(HALL.w * (BANK.depth + RIVER.width) * 16 * 0.85);
  });
});
