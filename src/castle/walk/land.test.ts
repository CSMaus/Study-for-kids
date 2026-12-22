import { describe, expect, it } from "vitest";
import { ANNEX_IDS } from "../ids";
import { RIVER } from "../outer/site/data";
import { bridgesOf, inRiver } from "../outer/site/river";
import { CASTLE_AT } from "../outer/place";
import { stateAt } from "./access";
import { canStand } from "./grid";
import { isSafe, landOn } from "./session";
import { worldPlace } from "./world";

/** a point pressed on the map of the world (5.2): the hero is set down there when it can stand there, else at the nearest point it can, never in the water, a wall or a house */

const whole = worldPlace({ picture: [], state: stateAt(20, ANNEX_IDS, true) });
const bridges = bridgesOf();
const onBridge = (x: number): boolean => bridges.some((b) => x > b.deck.x0 - 3 && x < b.deck.x1 + 3);

describe("A point pressed on the map of the world", () => {
  it("in the water of the river lands on the nearest bank", () => {
    let tried = 0;
    for (const r of RIVER) {
      const x = (r.x0 + r.x1) / 2;
      const z = (r.z0 + r.z1) / 2;
      if (onBridge(x) || !inRiver(x, z) || x < -50 || x > 26) continue;
      tried++;
      const at = landOn(whole, x, z);
      expect(at, `${x} ${z}`).not.toBeNull();
      if (!at) continue;
      expect(inRiver(at.x, at.z), `${x} ${z}`).toBe(false);
      expect(canStand(whole.cells, at.x, at.z, at.floor)).toBe(true);
      // the bank, not somewhere far: no farther than the half of the river's width and a little
      const half = Math.min(r.x1 - r.x0, r.z1 - r.z0) / 2;
      expect(Math.hypot(at.x - x, at.z - z), `${x} ${z}`).toBeLessThan(half + 2);
    }
    expect(tried).toBeGreaterThan(2);
  });

  it("on open ground lands at the very point, and in the castle's walls or off the world at a safe point near it", () => {
    const meadow = landOn(whole, 0, 0);
    expect(meadow).toEqual({ x: 0, z: 0, floor: 0 });
    for (const [x, z] of [[CASTLE_AT.x, CASTLE_AT.z], [-500, 500], [500, -500]] as const) {
      const at = landOn(whole, x, z);
      expect(at, `${x} ${z}`).not.toBeNull();
      if (at) expect(isSafe(whole, at), `${x} ${z}`).toBe(true);
    }
  });
});
