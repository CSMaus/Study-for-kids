import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import { BURROW_IDS, BURROW_WAY } from "../burrow/ids";
import { BANK, EDGE, HALL, PLATFORM, PLATFORM_TOP, RIVER, RIVER_ZONE, SHOAL, STAIR, data, groundAt } from "../burrow/hall/data";
import { place as hall } from "../burrow/hall";
import { BOARD, BOARDS, CHEST, LEDGE, NOTCHES, POLES, RAMP, RAMP_KNEE, RAMP_LOW, RAMP_MID, TIES, boardBodies, chestBodies, rampTop } from "../burrow/hall/things";
import { ROOM_IDS } from "../ids";
import { STEP_MOST } from "../kit/reach";
import { ROOM_DATA, builtRooms } from "../rooms/registry";
import { RAIL_PAIRS, built, fresh, lay, layRamp, railsOf, rampBuilt, rampOf, take, type Bridge } from "../burrow/hall/bridge";
import { railBodies } from "../burrow/hall/railing";
import { bridgeOf, withBridge } from "../state/rules";
import { emptyCastle, parseCastle } from "../state/shape";
import { BOARD_GAP, DECK, isFree, laidPoses, rampHead, tiesHidden } from "../burrow/hall/bridgeStage";

const BOARDS_N = BOARDS.map((b) => b.n);
import { UP_LINE, burrowPlace } from "./burrow";
import { CHEST_LINE, PLANK_LINES, chestNear, doPlank, plankAct, plankLine } from "./planks";
import { canStand, cellOf, centreX, centreZ, reach, cellOfNode } from "./grid";
import { doorsBetween } from "./memory";
import { inZone, type Place } from "./place";
import { advance, createSession, doorAt, goBy, goTo, retarget } from "./session";
import { SWIM_SINK } from "./tuning";
import { NO_INTENT, inWater, swims, type Intent, type WalkEvent } from "./walker";

/**
 * the hall of the burrow under the old stump as a place of the walk (.local/labyrinth/v2/pieces/02-descent.md, step 1: the way works): its three floors and its river are what its numbers
 * say, the one who comes in stands on the platform looking north, the stair is walked down and fallen off unharmed, the river is gone into and left by the shoal, and nowhere is a trap.
 * the burrow is no room of the castle: its name is in no list of the castle's.
 */

const STEP = 1 / 60;
const [SOUTH, EAST, NORTH, WEST] = [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2];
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
      for (const id of ["walk.stump.down", UP_LINE, "walk.ground.burrow", ...PLANK_LINES, CHEST_LINE]) {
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
      const [x, z] = [centreX(c, n), centreZ(c, n)];
      // (a board that lies on the bank is a low step: its top is the floor of the cells it covers)
      const ground = boardBodies().reduce((top, b) => (b.shape === "box" && x >= b.min[0] && x <= b.max[0] && z >= b.min[2] && z <= b.max[2] ? Math.max(top, b.max[1]) : top), groundAt(x, z));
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
    // (on the bank, or on a board that lies on it past the foot of the stair)
    expect(s.walker.floor).toBeGreaterThanOrEqual(BANK.top);
    expect(s.walker.floor).toBeLessThanOrEqual(BANK.top + BOARD.thick * 2 + 0.15);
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
    // a place that says `drop: false` holds the hero at its edges
    const walled: Place = { ...place, drop: false };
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
    // (the river of the hall is a block deep: one wades in it on its bed and does not swim)
    expect(swims(place, s.walker)).toBe(false);
    expect(s.walker.floor).toBeCloseTo(Math.max(RIVER.bed, SWIM), 5);
    // the banks are too high to be jumped onto out of the deep: the far bank is not come to yet (the bridge is a later piece)
    go(s, NORTH, 8, { forward: 1, jump: true });
    expect(inWater(place, s.walker) || s.walker.lift > 0).toBe(true);
    expect(s.walker.floor).toBeLessThan(RIVER.top);
    // east to the wall, then south: the rim, the shoal, the steps, the bank
    go(s, EAST, 12);
    go(s, SOUTH, 9);
    go(s, EAST, 3);
    go(s, SOUTH, 4);
    // (on the bank, or on a board that lies on it)
    expect(s.walker.floor).toBeGreaterThanOrEqual(BANK.top);
    expect(s.walker.floor).toBeLessThanOrEqual(BANK.top + BOARD.thick * 2 + 0.15);
    expect(s.walker.z).toBeGreaterThan(RIVER_ZONE.z1);
    expect(s.rescued).toBe(0);
  });

  it("holds the hero on no wood of the bridge but a board that is laid: the poles are thin and the vines thinner, one who goes off the bank along a pole falls into the water and does not come to the far bank, and nothing of them is a roof; with the 3 and the 4 laid one walks over", () => {
    const deck = POLES.top + 0.02;
    expect(POLES.thick).toBeLessThanOrEqual(0.2);
    // no pole and no vine is a floor over the river
    for (const x of [POLES.west, POLES.east]) for (const z of NOTCHES) expect(canStand(c, x, z, deck), `pole at ${x}, ${z}`).toBe(false);
    for (const z of TIES) expect(canStand(c, (POLES.west + POLES.east) / 2, z, deck), `vine at ${z}`).toBe(false);
    // off the bank along each pole, and between them: into the water, and by walking on one does not come out on the far bank
    for (const x of [POLES.west, POLES.east, (POLES.west + POLES.east) / 2]) {
      const s = createSession(place, BURROW_WAY);
      putAt(s, x, RIVER_ZONE.z1 + 0.6, BANK.top);
      go(s, NORTH, 1);
      expect(inWater(place, s.walker), `off the bank at x ${x}`).toBe(true);
      go(s, NORTH, 6);
      expect(s.walker.z, `along x ${x}`).toBeGreaterThan(RIVER_ZONE.z0);
      expect(s.walker.floor + s.walker.lift).toBeLessThan(-1);
      expect(s.rescued).toBe(0);
    }
    // a pole is no roof: a jump out of the water under it rises as high as one in the open
    const s = createSession(place, BURROW_WAY);
    const most = (x: number): number => {
      putAt(s, x, NOTCHES[3], c.floor[cellOf(c, x, NOTCHES[3])]);
      let top = -Infinity;
      for (let t = 0; t < 1.5; t += STEP) {
        advance(s, { ...NO_INTENT, jump: true }, STEP, false);
        top = Math.max(top, s.walker.floor + s.walker.lift + 1.8);
      }
      return top;
    };
    expect(most(POLES.east)).toBeCloseTo(most(POLES.east + 1.5), 5);
    // the same way with the bridge of the 3 and the 4: dry to the far bank
    const whole = burrowPlace(hall, undefined, (lay(take((lay(take(fresh(), 1) as Bridge) as { next: Bridge }).next, 2) as Bridge) as { next: Bridge }).next);
    const over = createSession(whole, BURROW_WAY);
    putAt(over, (POLES.west + POLES.east) / 2, RIVER_ZONE.z1 + 0.6, BANK.top);
    const heard = go(over, NORTH, 4);
    expect(heard.some((e) => "surface" in e && e.surface === "water")).toBe(false);
    expect(over.walker.z).toBeLessThan(RIVER_ZONE.z0);
    expect(over.walker.floor).toBeCloseTo(0, 1);
  });

  it("lets the hero jump onto every thing whose top is no more than a jump over the floor beside it, from each side that floor is on: no top that is seen is fallen through or walled off", () => {
    const WEST = (3 * Math.PI) / 2;
    const missed: string[] = [];
    let tried = 0;
    for (const solid of place.solids) {
      const b = solid.body;
      if (b.shape !== "box" || b.step) continue;
      const [x0, x1, z0, z1, top] = [b.min[0], b.max[0], b.min[2], b.max[2], b.max[1]];
      if (x1 - x0 < 0.25 || z1 - z0 < 0.25) continue;
      const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
      for (const [x, z, yaw, side] of [[x0 - 0.7, mz, EAST, "west"], [x1 + 0.7, mz, WEST, "east"], [mx, z0 - 0.7, SOUTH, "north"], [mx, z1 + 0.7, NORTH, "south"]] as const) {
        const n = cellOf(c, x, z);
        if (n < 0 || c.taken[n] === 1) continue;
        const floor = c.floor[n];
        // (something higher stands over this thing, or its top is over the reach of a jump from here, or it is no more than a step: not this test's)
        if (top - floor > 1.15 || top - floor <= 0.3 || Math.abs((place.heights?.perch[cellOf(c, mx, mz)] ?? 0) - top) > 1e-4) continue;
        const s = createSession(place, BURROW_WAY);
        Object.assign(s.walker, { x, z, floor, eye: floor + 1.8, lift: 0, rise: 0, perched: false });
        tried++;
        go(s, yaw, 0.5, { forward: 1, jump: true });
        go(s, yaw, 0.6, {});
        if (s.walker.floor < top - 1e-3) missed.push(`thing top ${top} at ${mx.toFixed(2)}; ${mz.toFixed(2)} from the ${side}: stands on ${s.walker.floor.toFixed(2)}`);
      }
    }
    // and every rise of the floor itself that is over a step and under a jump: from the low side, a block back from the edge, a run and a jump land on the high side
    const ways = [[1, 0, EAST], [-1, 0, WEST], [0, 1, SOUTH], [0, -1, NORTH]] as const;
    for (let n = 0; n < c.floor.length; n++) {
      if (c.taken[n] === 1) continue;
      const [i, j] = [n % c.w, Math.floor(n / c.w)];
      for (const [di, dj, yaw] of ways) {
        const [a, b2] = [i + di, j + dj];
        if (a < 0 || b2 < 0 || a >= c.w || b2 >= c.h) continue;
        const m = b2 * c.w + a;
        const rise = c.floor[m] - c.floor[n];
        if (c.taken[m] === 1 || rise <= STEP_MOST + 1e-6 || rise > 1.15) continue;
        // (one in four of the edges, and only where the hero has a block of the low floor to run on, and the high floor goes on a block past the edge)
        if ((i + j) % 4 !== 0) continue;
        const back = cellOf(c, centreX(c, n) - di * 1, centreZ(c, n) - dj * 1);
        const on = cellOf(c, centreX(c, m) + di * 0.75, centreZ(c, m) + dj * 0.75);
        if (back < 0 || on < 0 || c.taken[back] === 1 || c.taken[on] === 1 || Math.abs(c.floor[back] - c.floor[n]) > 1e-6 || Math.abs(c.floor[on] - c.floor[m]) > 1e-6) continue;
        const s = createSession(place, BURROW_WAY);
        Object.assign(s.walker, { x: centreX(c, back), z: centreZ(c, back), floor: c.floor[n], eye: c.floor[n] + 1.8, lift: 0, rise: 0, perched: false });
        tried++;
        go(s, yaw, 0.12);
        go(s, yaw, 0.5, { forward: 1, jump: true });
        go(s, yaw, 0.5, {});
        if (s.walker.floor < c.floor[m] - 1e-3) missed.push(`floor ${c.floor[n].toFixed(2)} to ${c.floor[m].toFixed(2)} at ${centreX(c, m).toFixed(2)}; ${centreZ(c, m).toFixed(2)}: stands on ${s.walker.floor.toFixed(2)} at ${s.walker.x.toFixed(2)}; ${s.walker.z.toFixed(2)}`);
      }
    }
    expect(missed.slice(0, 12)).toEqual([]);
    expect(tried).toBeGreaterThan(0);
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

describe("The boards of the bridge in the hall of the burrow", () => {
  const placeOf = (b: Bridge): Place => burrowPlace(hall, undefined, b);
  const laidOn = (b: Bridge, board: number): Bridge => (lay(take(b, board) as Bridge) as { next: Bridge }).next;
  /** off the near bank between the two poles, where only a board holds one */
  const ontoBridge = (s: ReturnType<typeof createSession>): void => {
    putAt(s, -1, RIVER_ZONE.z1 + 0.5, BANK.top);
    go(s, NORTH, 0.3);
    go(s, NORTH, 0.7, {});
  };

  it("have their bodies where the riddle has them: a board taken leaves bare ground, the 3 laid in the bridge is walked 6 blocks over the water dry between the poles, and past its end one falls in", () => {
    // the 1 is taken: the ground it lay on is the bank again
    const [x, z] = [5.1, 9.96];
    expect(c.floor[cellOf(c, x, z)]).toBeCloseTo(BANK.top + BOARD.thick, 5);
    const bare = placeOf(take(fresh(), 0) as Bridge);
    expect(bare.cells.floor[cellOf(bare.cells, x, z)]).toBeCloseTo(BANK.top, 5);
    // a board of the bridge is drawn from the bank on, a gap from the board before it, and up to the tie at the edge of what is laid: in no tie that is still drawn
    for (const b of [laidOn(fresh(), 1), laidOn(laidOn(fresh(), 0), 3), laidOn(laidOn(fresh(), 1), 2)]) {
      const ends = laidPoses(b).map(({ pose }) => [pose.at[2] - pose.long / 2, pose.at[2] + pose.long / 2]);
      expect(ends[0][1]).toBe(RIVER_ZONE.z1);
      ends.forEach(([far, near], k) => {
        for (const tie of TIES.slice(tiesHidden(b))) expect(far >= tie + POLES.tie / 2 - 1e-9 || near <= tie - POLES.tie / 2 + 1e-9, `board ${k} and the tie at ${tie}`).toBe(true);
        if (k > 0) expect(ends[k - 1][0] - near).toBeCloseTo(BOARD_GAP, 9);
      });
    }
    // the 3 in the bridge
    const s = createSession(placeOf(laidOn(fresh(), 1)), BURROW_WAY);
    ontoBridge(s);
    expect(s.walker.z).toBeLessThan(RIVER_ZONE.z1);
    expect([s.walker.floor, s.walker.lift]).toEqual([expect.closeTo(DECK, 5), 0]);
    const far = RIVER_ZONE.z1 - 6;
    const heard: WalkEvent[] = [];
    for (let n = 0; n < 200 && s.walker.z > far + 0.5; n++) heard.push(...go(s, NORTH, STEP));
    expect(s.walker.z).toBeLessThan(far + 0.5);
    expect(s.walker.floor).toBeCloseTo(DECK, 5);
    expect(heard.some((e) => "surface" in e && e.surface === "water")).toBe(false);
    go(s, NORTH, 0.5);
    go(s, NORTH, 1, {});
    expect(s.walker.z).toBeLessThan(far);
    expect(inWater(s.place, s.walker)).toBe(true);
  });

  it("are a bridge when 3 and 4 are laid: one walks between the poles from the near bank to the far one, dry", () => {
    const b = laidOn(laidOn(fresh(), 1), 2);
    expect(built(b)).toBe(true);
    const s = createSession(placeOf(b), BURROW_WAY);
    ontoBridge(s);
    const heard = go(s, NORTH, 3.2);
    expect(heard.some((e) => "surface" in e && e.surface === "water")).toBe(false);
    expect(s.walker.z).toBeLessThan(RIVER_ZONE.z0);
    expect(s.walker.floor).toBeCloseTo(0, 1);
    expect(s.rescued).toBe(0);
  });

  it("are a bridge again after the game was shut: the place made of the built bridge that the state of the castle kept and gave back is walked dry to the far bank", () => {
    const b = laidOn(laidOn(laidOn(fresh(), 0), 4), 2);
    expect(built(b)).toBe(true);
    // (the state as the browser holds it: text, and read again)
    const again = bridgeOf(parseCastle(JSON.parse(JSON.stringify(withBridge(emptyCastle(), b)))) ?? emptyCastle());
    expect(again).toEqual(b);
    const s = createSession(placeOf(again), BURROW_WAY);
    ontoBridge(s);
    const heard = go(s, NORTH, 3.2);
    expect(heard.some((e) => "surface" in e && e.surface === "water")).toBe(false);
    expect(s.walker.z).toBeLessThan(RIVER_ZONE.z0);
    expect(s.walker.floor).toBeCloseTo(0, 1);
    expect(s.rescued).toBe(0);
  });

  it("are taken, put down, laid and taken off with the key of action, each where the hero stands for it, and the place is made again after each", () => {
    const s = createSession(place, BURROW_WAY);
    let b = fresh();
    const press = (kind: string): void => {
      const act = plankAct(s.place, b, s.walker);
      expect(act?.kind, `the key at ${s.walker.x}; ${s.walker.z}`).toBe(kind);
      const done = doPlank(b, act as NonNullable<typeof act>);
      expect(done).not.toBeNull();
      b = (done as NonNullable<typeof done>).next;
      retarget(s, placeOf(b), BURROW_WAY);
    };
    // only a board that no board lies on is taken: the 1 and the first 2
    expect([0, 1, 2, 3, 4].map((k) => isFree(b, k))).toEqual([true, false, false, false, true]);
    // 1. by the 1, the shoulder free: it is taken
    putAt(s, 3.6, 10, BANK.top);
    s.walker.facing = EAST;
    expect(plankLine(plankAct(s.place, b, s.walker) as NonNullable<ReturnType<typeof plankAct>>)).toBe("walk.burrow.take1");
    press("take");
    expect(b.held).toBe(0);
    expect(s.place.cells.floor[cellOf(s.place.cells, 5.1, 9.96)]).toBeCloseTo(BANK.top, 5);
    // 2. on the bank away from the bridge: it is put down before the hero, straight, and is a step there
    press("put");
    expect(b.held).toBeNull();
    expect(b.lying[0].yaw % 90).toBe(0);
    expect(s.place.cells.floor[cellOf(s.place.cells, b.lying[0].x, b.lying[0].z)]).toBeCloseTo(BANK.top + BOARD.thick, 5);
    expect(Math.hypot(b.lying[0].x - s.walker.x, b.lying[0].z - s.walker.z)).toBeGreaterThan(1.5);
    // (it is taken again from where it was put)
    press("take");
    // 3. on the bank by the poles with a board: it is laid into the bridge
    putAt(s, -1, RIVER_ZONE.z1 + 0.6, BANK.top);
    s.walker.facing = NORTH;
    press("lay");
    expect([b.held, b.laid]).toEqual([null, [0]]);
    expect(canStand(s.place.cells, -1, RIVER_ZONE.z1 - 1, DECK)).toBe(true);
    // 4. there with a free shoulder: the last board is taken off
    press("takeoff");
    expect([b.held, b.laid]).toEqual([0, []]);
    expect(canStand(s.place.cells, -1, RIVER_ZONE.z1 - 1, DECK)).toBe(false);
    press("lay");
    // on the end of the board the next one is laid from there
    putAt(s, -1, RIVER_ZONE.z1 - 1.5, DECK);
    expect(plankAct(s.place, b, s.walker)).toBeNull();
    expect(plankAct(s.place, { ...b, held: 4, lying: { 1: b.lying[1], 2: b.lying[2], 3: b.lying[3] } }, s.walker)?.kind).toBe("lay");
    // 5. on the platform nothing is done with a board, on the shoulder or not; nor in the air
    putAt(s, EDGE.west + 2, EDGE.south - 2, PLATFORM_TOP);
    expect(plankAct(s.place, b, s.walker)).toBeNull();
    expect(plankAct(s.place, take(b, 4) as Bridge, s.walker)).toBeNull();
    putAt(s, 3.6, 10, BANK.top);
    expect(plankAct(s.place, b, { ...s.walker, lift: 0.4 })).toBeNull();
    // a board longer than what is left stays on the shoulder
    const six = laidOn(laidOn(fresh(), 2), 3);
    const over = doPlank(take(six, 4) as Bridge, { kind: "lay" });
    expect(over?.event).toBe("over");
    expect(over?.next.held).toBe(4);
    expect(doPlank(take(laidOn(fresh(), 2), 1) as Bridge, { kind: "lay" })?.event).toBe("built");
  });

  it("keep the hero that carries one from every edge: with a board it stops on the bank before the water, walking or jumping, and on the end of a laid board; with none it falls in", () => {
    const s = createSession(placeOf(laidOn(fresh(), 1)), BURROW_WAY);
    const dry = (): boolean => !inWater(s.place, s.walker) && s.walker.lift === 0;
    // off the bank east of the bridge, toward the water: with a board the bank holds, by a step and by a jump
    putAt(s, 2, RIVER_ZONE.z1 + 0.6, BANK.top);
    s.walker.carry = 2;
    go(s, NORTH, 1.2);
    go(s, NORTH, 1.5, { forward: 1, jump: true });
    go(s, NORTH, 1, {});
    expect([s.walker.floor, dry()]).toEqual([BANK.top, true]);
    expect(s.walker.z).toBeGreaterThanOrEqual(RIVER_ZONE.z1);
    expect(s.walker.z).toBeLessThan(RIVER_ZONE.z1 + 0.5);
    // with no board the same step is a fall into the river, as it was
    s.walker.carry = 0;
    go(s, NORTH, 1.2);
    go(s, NORTH, 0.8, {});
    expect(inWater(s.place, s.walker)).toBe(true);
    // with a board down onto the laid 3 (the bank is a block over it) and along it to its end: there it stands, by a step, by a jump and to both sides
    const far = RIVER_ZONE.z1 - 6;
    putAt(s, -1, RIVER_ZONE.z1 + 0.5, BANK.top);
    s.walker.carry = 2;
    go(s, NORTH, 4);
    go(s, NORTH, 1.5, { forward: 1, jump: true });
    go(s, NORTH, 1, {});
    expect([s.walker.floor, dry()]).toEqual([expect.closeTo(DECK, 5), true]);
    expect(s.walker.z).toBeGreaterThanOrEqual(far);
    expect(s.walker.z).toBeLessThan(far + 0.5);
    for (const yaw of [WEST, EAST]) {
      go(s, yaw, 1.5);
      go(s, yaw, 1.5, { forward: 1, jump: true });
      go(s, yaw, 1, {});
      expect([s.walker.floor, dry()], `to ${yaw}`).toEqual([expect.closeTo(DECK, 5), true]);
    }
    // and off the side of the stair it does not fall with a board
    putAt(s, EDGE.west + 10.5, EDGE.south - 1.5, 6.5);
    go(s, NORTH, 1);
    expect(s.walker.floor).toBe(6.5);
  });

  it("have a railing set pair by pair once the bridge is built: the key sets eight pairs from where the bridge begins, the railing holds the one on the boards from both sides, walking and jumping, the way along is free, and one swims under it", () => {
    const s = createSession(placeOf(laidOn(fresh(), 1)), BURROW_WAY);
    putAt(s, -1, RIVER_ZONE.z1 + 0.6, BANK.top);
    // (no railing on a bridge that is not built)
    expect(plankAct(s.place, laidOn(fresh(), 1), s.walker)?.kind).toBe("takeoff");
    let b = laidOn(laidOn(fresh(), 1), 2);
    retarget(s, placeOf(b), BURROW_WAY);
    const events: string[] = [];
    for (let k = 0; k < RAIL_PAIRS; k++) {
      const act = plankAct(s.place, b, s.walker);
      expect(act?.kind, `pair ${k}`).toBe("rail");
      expect(plankLine(act as NonNullable<typeof act>)).toBe("walk.burrow.rail");
      const done = doPlank(b, act as NonNullable<typeof act>) as NonNullable<ReturnType<typeof doPlank>>;
      events.push(done.event);
      b = done.next;
      expect(railsOf(b)).toBe(k + 1);
      expect(railBodies(railsOf(b)).length).toBeGreaterThan(railBodies(k).length);
    }
    expect(events).toEqual([...Array.from({ length: RAIL_PAIRS - 1 }, () => "rail"), "railed"]);
    expect(plankAct(s.place, b, s.walker)).toBeNull();
    // (a board that is left is still taken and put down, and the railing stands)
    expect(railsOf(take(b, 0) as Bridge)).toBe(RAIL_PAIRS);
    // the railed bridge: over it dry, and from its middle neither side is left
    retarget(s, placeOf(b), BURROW_WAY);
    ontoBridge(s);
    go(s, NORTH, 1);
    for (const yaw of [WEST, EAST]) {
      go(s, yaw, 1.5);
      go(s, yaw, 2, { forward: 1, jump: true });
      go(s, yaw, 1, {});
      expect([s.walker.floor, s.walker.lift, inWater(s.place, s.walker)], `to ${yaw}`).toEqual([expect.closeTo(DECK, 5), 0, false]);
      // (and its body, 0.3 about its middle, is in no vine: the vines are 0.19 out from the edges of the boards)
      expect(s.walker.x).toBeGreaterThan(POLES.west + 0.2);
      expect(s.walker.x).toBeLessThan(POLES.east - 0.2);
    }
    const heard = go(s, NORTH, 3.2);
    expect(heard.some((e) => "surface" in e && e.surface === "water")).toBe(false);
    expect(s.walker.z).toBeLessThan(RIVER_ZONE.z0);
    // without the railing the same walk to the side is a fall
    const bare = createSession(placeOf(laidOn(laidOn(fresh(), 1), 2)), BURROW_WAY);
    ontoBridge(bare);
    go(bare, WEST, 1.5);
    go(bare, WEST, 1, {});
    expect(inWater(bare.place, bare.walker)).toBe(true);
    // and the one in the water goes under the railed bridge from one side of it to the other
    retarget(bare, placeOf(b), BURROW_WAY);
    for (let n = 0; n < 20 && bare.walker.x < POLES.east + 2; n++) go(bare, EAST, 1);
    expect(bare.walker.x).toBeGreaterThan(POLES.east + 2);
    expect(inWater(bare.place, bare.walker)).toBe(true);
  });

  it("that the built bridge left over are laid into the ramp to the ledge with the same key: the bare poles are not climbed, walking or jumping; each board is laid from where the boards end; the whole ramp is walked up onto the ledge and down again; with a board on the shoulder no side of it is fallen off", () => {
    const bridge = laidOn(laidOn(fresh(), 1), 2);
    const s = createSession(placeOf(bridge), BURROW_WAY);
    let riddle = bridge;
    const act = (kind: string): void => {
      const what = plankAct(s.place, riddle, s.walker);
      expect(what?.kind, `${kind} at ${s.walker.x.toFixed(2)}; ${s.walker.z.toFixed(2)} on ${s.walker.floor.toFixed(2)}`).toBe(kind);
      riddle = (doPlank(riddle, what as NonNullable<typeof what>) as { next: Bridge }).next;
      retarget(s, placeOf(riddle), BURROW_WAY);
    };
    // the bare poles: from before the foot the hero goes east along them, walking and jumping, and never stands higher than the knee of root at their foot (it walks between them)
    for (const intent of [{ forward: 1 }, { forward: 1, jump: true }]) {
      putAt(s, RAMP_LOW - 1.5, RAMP_MID, 0);
      for (let n = 0; n < 240; n++) {
        go(s, EAST, STEP, intent);
        expect(s.walker.floor, JSON.stringify(intent)).toBeLessThanOrEqual(RAMP_KNEE.max[1] + 1e-6);
      }
    }
    // with no board on the shoulder the key does nothing at the foot
    putAt(s, RAMP_LOW - 0.3, RAMP_MID, RAMP_KNEE.max[1]);
    expect(plankAct(s.place, riddle, s.walker)).toBeNull();
    // the three boards, each brought to where the boards end: the 2 from before the foot, then the 1 and the other 2 from the end of the board before
    const lays: readonly (readonly [number, number])[] = [[3, 0], [0, 2], [4, 3]];
    for (const [board, cells] of lays) {
      riddle = take(riddle, board) as Bridge;
      s.walker.carry = BOARDS_N[board];
      const head = rampHead(cells);
      if (cells === 0) putAt(s, head - 0.3, RAMP_MID, RAMP_KNEE.max[1]);
      else putAt(s, head - 0.6, RAMP_MID, s.place.cells.deck[cellOf(s.place.cells, head - 0.6, RAMP_MID)]);
      // with the board on the shoulder the hero comes to the end of the boards and is held there, and at both sides of the ramp
      if (cells > 0) {
        const high = s.walker.floor;
        for (const yaw of [EAST, NORTH, SOUTH]) {
          go(s, yaw, 1, { forward: 1, jump: true });
          go(s, yaw, 0.5, {});
          expect(s.walker.floor, `held at ${cells} cells, going ${yaw.toFixed(1)}`).toBeGreaterThan(high - STEP_MOST);
        }
        expect(s.walker.x).toBeLessThan(head + 0.3);
      }
      act("lay");
      s.walker.carry = 0;
    }
    expect([rampBuilt(riddle), rampOf(riddle)]).toEqual([true, [3, 0, 4]]);
    // the last board of a ramp that is not whole is taken off from the end of the board before it
    const part = (layRamp(take(bridge, 3) as Bridge) as { next: Bridge }).next;
    const t = createSession(placeOf(part), BURROW_WAY);
    putAt(t, rampHead(0) - 0.3, RAMP_MID, RAMP_KNEE.max[1]);
    expect(plankAct(t.place, part, t.walker)).toEqual({ kind: "takeoff", ramp: true });
    // the whole ramp: from before the foot east up the boards, no step of it over a step, then north over the sill onto the ledge, past the end of the chest
    putAt(s, RAMP_LOW - 1.2, RAMP_MID, 0);
    let [was, most] = [s.walker.floor, 0];
    for (let n = 0; n < 400 && s.walker.x < LEDGE.x1 - 0.3; n++) {
      go(s, EAST, STEP);
      most = Math.max(most, s.walker.floor - was);
      was = s.walker.floor;
    }
    expect(most).toBeLessThanOrEqual(STEP_MOST);
    expect(s.walker.x).toBeGreaterThan(LEDGE.x1 - 0.4);
    expect(Math.abs(s.walker.floor - rampTop(s.walker.x))).toBeLessThan(0.2);
    go(s, NORTH, 1);
    go(s, NORTH, 0.3, {});
    expect([s.walker.floor, s.walker.lift]).toEqual([expect.closeTo(LEDGE.top, 5), 0]);
    expect(s.walker.z).toBeLessThan(CHEST.z - CHEST.deep);
    // along the ledge west, behind the chest
    go(s, WEST, 0.5);
    expect(s.walker.floor).toBeCloseTo(LEDGE.top, 5);
    expect(s.walker.x).toBeLessThan(CHEST.x);
    // and back: from the end of the ledge south over the sill, west down the boards to the floor
    putAt(s, LEDGE.x1 - 0.3, LEDGE.z1 - 0.5, LEDGE.top);
    go(s, SOUTH, 0.35);
    go(s, SOUTH, 0.3, {});
    expect(s.walker.z).toBeGreaterThan(RAMP.z0);
    expect(Math.abs(s.walker.floor - rampTop(s.walker.x))).toBeLessThan(0.2);
    go(s, WEST, 3);
    go(s, WEST, 0.5, {});
    expect(s.walker.floor).toBeCloseTo(0, 5);
    expect(s.walker.x).toBeLessThan(RAMP_LOW);
    expect(s.rescued).toBe(0);
    // no one walks under the low end of the boards: from the south side of the foot going north the hero is stopped by them
    putAt(s, RAMP_LOW + 1, RAMP.z0 + BOARD.wide + 1.2, 0);
    go(s, NORTH, 2);
    expect(s.walker.z).toBeGreaterThan(RAMP.z0 + BOARD.wide);
    expect(s.walker.floor).toBe(0);
  });

  it("the chest on the ledge is opened from the ledge beside it and behind it, once, with no board on the shoulder; its lid then stands behind it, and the hero who stood there is moved out of it", () => {
    const s = createSession(placeOf(fresh()), BURROW_WAY);
    const [side, back] = [CHEST.x + CHEST.wide / 2 + 0.4, CHEST.z - CHEST.deep / 2 - 0.35];
    for (const [x, z] of [[side, CHEST.z], [CHEST.x, back]] as const) {
      putAt(s, x, z, LEDGE.top);
      expect(chestNear(fresh(), false, s.walker), `at ${x}; ${z}`).toBe(true);
      expect(chestNear(fresh(), true, s.walker)).toBe(false);
      expect(chestNear(take(fresh(), 0) as Bridge, false, s.walker)).toBe(false);
    }
    // not from the far end of the ledge, nor from the floor under it
    putAt(s, LEDGE.x0 + 1, CHEST.z, LEDGE.top);
    expect(chestNear(fresh(), false, s.walker)).toBe(false);
    putAt(s, CHEST.x, LEDGE.z1 + 0.5, 0);
    expect(chestNear(fresh(), false, s.walker)).toBe(false);
    // the lid is thrown back over where the hero stands
    putAt(s, CHEST.x, back, LEDGE.top);
    retarget(s, burrowPlace(hall, undefined, fresh(), true), BURROW_WAY);
    const lid = chestBodies(true).flatMap((b) => (b.shape === "box" && b.max[1] > LEDGE.top + CHEST.body + 0.1 ? [b] : []));
    expect(lid.length).toBeGreaterThan(0);
    expect(s.walker.floor).toBeCloseTo(LEDGE.top, 5);
    for (const b of lid) expect(Math.hypot(Math.max(b.min[0] - s.walker.x, 0, s.walker.x - b.max[0]), Math.max(b.min[2] - s.walker.z, 0, s.walker.z - b.max[2]))).toBeGreaterThan(0.2);
    expect(Math.hypot(s.walker.x - CHEST.x, s.walker.z - back)).toBeLessThan(1);
    // and one still goes round it: from its east side behind it to its west side
    putAt(s, side, back - 0.6, LEDGE.top);
    go(s, WEST, 1);
    expect(s.walker.x).toBeLessThan(CHEST.x - CHEST.wide / 2);
    expect(s.walker.floor).toBeCloseTo(LEDGE.top, 5);
  });

  it("weigh on the shoulder: with the 4 the hero goes 3 blocks a second, does not run, and its jump is the usual one, 1.2 blocks", () => {
    const s = createSession(placeOf(laidOn(laidOn(fresh(), 1), 2)), BURROW_WAY);
    const walked = (carry: number, run: boolean): number => {
      putAt(s, 6, -8, 0);
      s.walker.carry = carry;
      go(s, WEST, 1, { forward: 1, run });
      return 6 - s.walker.x;
    };
    expect(walked(0, false)).toBeCloseTo(5, 0);
    expect(walked(4, false)).toBeCloseTo(3, 1);
    expect(walked(4, true)).toBeCloseTo(3, 1);
    expect(walked(3, false)).toBeCloseTo(3.5, 1);
    expect(walked(1, false)).toBeCloseTo(4, 1);
    let top = 0;
    putAt(s, 6, -8, 0);
    s.walker.carry = 4;
    for (let t = 0; t < 1; t += STEP) {
      advance(s, { ...NO_INTENT, jump: t === 0 }, STEP, false);
      top = Math.max(top, s.walker.lift);
    }
    expect(top).toBeGreaterThan(1.1);
    expect(top).toBeLessThan(1.3);
  });
});
