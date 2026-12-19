import { afterAll, describe, expect, it } from "vitest";
import { insideRects, type Tick } from "@/world/guest";
import { dragonGuest, MEADOW_FREE, type DragonGuest } from "./guest";
import { STAND_PLACE } from "./stand";

/** the dragon as a guest of the world: put at a place with a turn, flying between two named places, in one place of the world at a time */

const tick = (time: number, dt = 0.05, still = false): Tick => ({ time, dt, still, night: 0 });
const options = { perch: STAND_PLACE.perch, meadow: STAND_PLACE.meadow, scale: 0.36 };
const run = (g: DragonGuest, from: number, until: () => boolean, most = 1200): number => {
  let t = from;
  for (let n = 0; n < most && !until(); n++) {
    t += 0.05;
    g.advance(tick(t));
  }
  return t;
};

const made: DragonGuest[] = [];
afterAll(() => made.forEach((g) => g.dispose()));
const guest = (o: Partial<Parameters<typeof dragonGuest>[0]> = {}) => {
  const g = dragonGuest({ ...options, ...o });
  made.push(g);
  return g;
};

describe("The dragon guest", () => {
  it("stands on the perch with its turn and size, and keeps a free place of 8 blocks round the meadow landing", () => {
    const g = guest();
    expect(g.where()).toBe("perch");
    expect(g.object.position.toArray()).toEqual([...STAND_PLACE.perch.at]);
    expect(g.object.scale.x).toBeCloseTo(0.36);
    expect(g.object.rotation.y).toBeCloseTo(STAND_PLACE.perch.yaw);
    const [mx, , mz] = STAND_PLACE.meadow.at;
    expect(insideRects(g.footprints, mx + MEADOW_FREE - 0.1, mz)).toBe(true);
    expect(insideRects(g.footprints, mx + MEADOW_FREE + 0.1, mz)).toBe(false);
  });

  it("flies from the perch to the meadow and back, lands where it was told facing the way it was told, and is in one place at a time", () => {
    const g = guest();
    const seen: string[] = [];
    g.onWhere((w) => seen.push(w));
    expect(g.fly()).toBe(true);
    expect(g.fly()).toBe(false);
    const t = run(g, 0, () => g.where() === "meadow");
    expect(g.where()).toBe("meadow");
    run(g, t, () => false, 80);
    const [mx, my, mz] = STAND_PLACE.meadow.at;
    expect(g.object.position.x).toBeCloseTo(mx, 1);
    expect(g.object.position.y).toBeCloseTo(my, 1);
    expect(g.object.position.z).toBeCloseTo(mz, 1);
    expect(Math.abs(Math.atan2(Math.sin(g.object.rotation.y - STAND_PLACE.meadow.yaw), Math.cos(g.object.rotation.y - STAND_PLACE.meadow.yaw)))).toBeLessThan(0.05);
    expect(g.fly()).toBe(true);
    const t2 = run(g, 100, () => g.where() === "perch");
    run(g, t2, () => false, 80);
    expect(g.object.position.y).toBeCloseTo(STAND_PLACE.perch.at[1], 1);
    expect(seen).toEqual(["meadow", "perch"]);
  });

  it("with the clock standing, the flight is a move at once", () => {
    const g = guest();
    expect(g.fly()).toBe(true);
    g.advance(tick(1, 0.05, true));
    expect(g.where()).toBe("meadow");
    expect(g.object.position.x).toBeCloseTo(STAND_PLACE.meadow.at[0], 1);
  });

  it("goes away over the edge and comes back from afar by a half circle, to land on the perch", () => {
    const g = guest({ where: "away" });
    expect(g.where()).toBe("away");
    expect(g.fly()).toBe(false);
    expect(g.come({ radius: 30, side: 1 })).toBe(true);
    expect(g.where()).toBe("perch");
    let t = 0;
    let wasOut = false;
    for (let n = 0; n < 1200; n++) {
      t += 0.05;
      g.advance(tick(t));
      if (g.object.position.distanceTo(g.object.position.clone().set(...STAND_PLACE.perch.at)) > 20) wasOut = true;
      if (g.dragon.state() === "alert") break;
    }
    expect(wasOut).toBe(true);
    expect(g.dragon.state()).toBe("alert");
    expect(g.object.position.x).toBeCloseTo(STAND_PLACE.perch.at[0], 1);
    expect(g.object.position.y).toBeCloseTo(STAND_PLACE.perch.at[1], 1);
  });
});
