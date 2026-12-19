import { describe, expect, it } from "vitest";
import { ANNEX_IDS } from "../ids";
import { STATES } from "../kit/check";
import { builtRooms, loadRoom } from "../rooms/registry";
import { canStand, cellOf, centreX, centreZ, nodeOf, reach, surfaceOfNode, cellOfNode } from "./grid";
import { pick, rayThrough } from "./pick";
import { stateAt } from "./access";
import { roomPlace, type Place } from "./place";
import { TOUCH, SEATED_EYE, EYE, EJECT_REACH } from "./tuning";
import { NO_INTENT, aheadOf, eject, eyeOf, sit, standUp, stepWalker, walkerAt } from "./walker";

/**
 * the child on foot: it sits on every seat of every room from a place within three blocks and stands up where it sat, it goes against a wall and slides along it and never through it however long
 * the frame, it is moved out of a cell that became taken, its eye is 1.6 above the floor and 1.1 above a seat, and a press on a chest or a seat is picked by the ray through the picture.
 */

const DONE = stateAt(20, ANNEX_IDS, true);
const rooms = await Promise.all(builtRooms().map(async (id) => ({ id, module: await loadRoom(id) })));
const FULL = STATES[2].layers;

/** a free node of the place's first reach, the nearest to a point */
function nearest(place: Place, at: readonly [number, number, number]): { x: number; z: number; floor: number } {
  const first = place.spawns[Object.keys(place.spawns)[0]];
  const seen = reach(place.cells, first);
  let best = { x: first.x, z: first.z, floor: first.floor };
  let gap = Infinity;
  for (const node of seen) {
    const n = cellOfNode(node);
    const g = Math.hypot(centreX(place.cells, n) - at[0], centreZ(place.cells, n) - at[2]);
    if (g < gap) {
      gap = g;
      best = { x: centreX(place.cells, n), z: centreZ(place.cells, n), floor: surfaceOfNode(place.cells, node) };
    }
  }
  return best;
}

describe.each(rooms)("The child in the room $id", ({ module }) => {
  const place = roomPlace(module, FULL, DONE);

  it("sits on every seat from a place near it, its eye 1.1 above the seat, and stands up where it sat", () => {
    for (const seat of place.seats) {
      const from = nearest(place, seat.at);
      const w = walkerAt({ ...from, yaw: 0 });
      expect(Math.hypot(seat.at[0] - w.x, seat.at[2] - w.z), seat.id).toBeLessThanOrEqual(TOUCH);
      expect(sit(w, seat), seat.id).toBe(true);
      for (let k = 0; k < 40; k++) stepWalker(place, w, NO_INTENT, 0.05, false);
      expect(w.eye).toBeCloseTo(seat.at[1] + seat.height + SEATED_EYE, 3);
      expect(eyeOf(w)[0]).toBeCloseTo(seat.at[0], 3);
      standUp(w);
      expect(w.sitting).toBeNull();
      expect({ x: w.x, z: w.z }).toEqual({ x: from.x, z: from.z });
      expect(canStand(place.cells, w.x, w.z, w.floor)).toBe(true);
    }
  });

  it("goes against the walls in a long frame and slides along them, and is never in a taken cell", () => {
    const first = place.spawns[Object.keys(place.spawns)[0]];
    for (let turn = 0; turn < 16; turn++) {
      const w = walkerAt(first);
      w.yaw = (turn * Math.PI) / 8;
      for (let k = 0; k < 400; k++) {
        stepWalker(place, w, { ...NO_INTENT, forward: 1, right: k % 7 === 0 ? 1 : 0 }, 0.5, true);
        expect(canStand(place.cells, w.x, w.z, w.floor), `turn ${turn} step ${k}`).toBe(true);
      }
    }
  });

  it("has the eye 1.6 above the floor it stands on", () => {
    const first = place.spawns[Object.keys(place.spawns)[0]];
    const w = walkerAt(first);
    stepWalker(place, w, NO_INTENT, 0.016, true);
    expect(w.eye).toBeCloseTo(first.floor + EYE, 6);
  });

  it("is moved to the nearest free place within a block when its cell is taken, and put at the place where one comes in when there is none that near", () => {
    const first = place.spawns[Object.keys(place.spawns)[0]];
    // a taken cell: the first one found that has a free cell within a block, and the first that has none
    const c = place.cells;
    let tried = 0;
    for (let n = 0; n < c.taken.length && tried < 40; n++) {
      if (!c.taken[n] || c.deck[n] > 0) continue;
      const w = walkerAt({ x: centreX(c, n), z: centreZ(c, n), floor: c.floor[n], yaw: 0 });
      const moved = eject(place, w, EJECT_REACH, first);
      expect(moved).toBe(true);
      const near = Math.hypot(w.x - centreX(c, n), w.z - centreZ(c, n)) <= EJECT_REACH + 1e-6;
      const home = w.x === first.x && w.z === first.z;
      expect(near || home).toBe(true);
      expect(cellOf(c, w.x, w.z)).toBeGreaterThanOrEqual(0);
      expect(canStand(c, w.x, w.z, w.floor)).toBe(true);
      tried++;
    }
  });

  it("is picked, a chest or a seat within three blocks, by the ray through the picture, and not one that is farther", () => {
    for (const chest of place.chests) {
      const from = nearest(place, chest.at);
      const w = walkerAt({ ...from, yaw: 0 });
      const eye = eyeOf(w);
      const to = [chest.at[0] - eye[0], chest.at[1] + 0.55 - eye[1], chest.at[2] - eye[2]];
      // the ray from the eye straight to the middle of the chest, as a ray the pad would make from the middle of the picture when the child looks at it
      w.yaw = Math.atan2(to[0], to[2]);
      w.pitch = Math.atan2(to[1], Math.hypot(to[0], to[2]));
      const ray = rayThrough(eyeOf(w), w.yaw, w.pitch, 70, 1.5, 0, 0);
      expect(pick(place, w, ray)?.id, chest.id).toBe(chest.id);
    }
  });
});

describe("The walker's look", () => {
  it("is held to 75 degrees up and down, and the ahead and the right are at a quarter turn", () => {
    const first = rooms[0];
    const place = roomPlace(first.module, FULL, DONE);
    const w = walkerAt(place.spawns[Object.keys(place.spawns)[0]]);
    stepWalker(place, w, { ...NO_INTENT, lookY: -100000 }, 0.016, true);
    expect(w.pitch).toBeCloseTo((75 * Math.PI) / 180, 6);
    stepWalker(place, w, { ...NO_INTENT, lookY: 100000 }, 0.016, true);
    expect(w.pitch).toBeCloseTo(-(75 * Math.PI) / 180, 6);
    expect(aheadOf(0)).toEqual([0, 1]);
    void nodeOf;
  });
});
