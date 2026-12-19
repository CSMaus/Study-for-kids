import { describe, expect, it } from "vitest";
import { ANNEX_IDS } from "../ids";
import { STATES } from "../kit/check";
import { builtRooms, loadRoom } from "../rooms/registry";
import type { RoomModule } from "../types";
import { indexOfSolids, reportOf, wander } from "@/test/walkCheck";
import { stateAt } from "./access";
import { roomPlace } from "./place";
import { WIDE_RADIUS } from "./tuning";

/**
 * the checks of the walk for every room of the castle in each of its three states of layers (40-WALK.md, section 3): where one comes in is free, every door, seat, chest and find can be reached,
 * the ways are wide enough for 0.9, no free ground is shut off, and a walker that goes at random never stands in a taken cell or in a solid and can always find its way back.
 */

/** the card asks for a test of properties on 1000 seeds: 1000 walks of 400 steps (about 120 blocks each, the same number of steps in all as 20 walks of 20 000 were), and 3 long walks of 20 000 beside them */
const SEEDS = 1000;
const STEPS = 400;
const LONG_SEEDS = 3;
const LONG_STEPS = 20000;
const DONE = stateAt(20, ANNEX_IDS, true);
/** the tower is being finished by another task; the walk is held to it all the same, and its own red tests are its own */
const rooms = await Promise.all(builtRooms().map(async (id) => ({ id, module: (await loadRoom(id)) as RoomModule })));

describe.each(rooms)("The walk in the room $id", ({ module }) => {
  describe.each(STATES)("in the state $name", ({ layers }) => {
    const place = roomPlace(module, layers, DONE);
    const report = reportOf(place);
    const index = indexOfSolids(place.solids);

    it("begins on free ground at every door, in one piece, and reaches every door, seat, chest and find", () => {
      for (const s of report.spawns) {
        expect(s.taken, `near the place of ${s.name}`).toBe(0);
        expect(s.reached, `from the place of ${s.name}`).toBeGreaterThan(0);
      }
      expect(report.apart).toEqual([]);
      expect(report.unreachable).toEqual([]);
      expect(report.pockets).toBe(0);
    });

    it("has a way of 0.9 to every door, seat, chest and find", () => {
      const wide = reportOf(roomPlace(module, layers, DONE, WIDE_RADIUS));
      expect(wide.apart).toEqual([]);
      expect(wide.unreachable).toEqual([]);
    });

    it(`keeps a walker that goes at random, on ${SEEDS} seeds for ${STEPS} steps and on ${LONG_SEEDS} for ${LONG_STEPS}, out of every taken cell and every solid, and able to come back`, { timeout: 120000 }, () => {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const w = wander(place, seed, STEPS, report.seen, index);
        expect(w.taken, `seed ${seed}`).toBe(0);
        expect(w.outside, `seed ${seed}`).toBe(0);
        expect(w.hit, `seed ${seed}`).toEqual([]);
        expect(w.home, `seed ${seed}`).toBe(true);
      }
      for (let seed = 1; seed <= LONG_SEEDS; seed++) {
        const w = wander(place, 100000 + seed, LONG_STEPS, report.seen, index);
        expect(w.taken, `long seed ${seed}`).toBe(0);
        expect(w.outside, `long seed ${seed}`).toBe(0);
        expect(w.hit, `long seed ${seed}`).toEqual([]);
        expect(w.home, `long seed ${seed}`).toBe(true);
      }
    });
  });
});
