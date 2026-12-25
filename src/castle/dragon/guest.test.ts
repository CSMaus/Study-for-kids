import { afterAll, describe, expect, it } from "vitest";
import { insideRects, type Tick } from "@/world/guest";
import { dragonGuest, LAND_LEFT, MEADOW_FREE, type DragonGuest } from "./guest";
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

/** the dragon by the field of a house's page: one place, no meadow, the short way in, and lying there watching */
describe("The dragon guest with no meadow", () => {
  const PERCH = { at: [-6, 0.5, 1] as const, yaw: -0.9 };
  const WATCHER = { turn: 1.1, tilt: 0.5 };
  const lone = (o: Partial<Parameters<typeof dragonGuest>[0]> = {}) => guest({ perch: PERCH, meadow: undefined, scale: 0.2, watcher: WATCHER, ...o });

  it("keeps no ground, and neither flies nor shows a flight", () => {
    const g = lone();
    expect(g.footprints).toEqual([]);
    expect(g.where()).toBe("perch");
    expect(g.fly()).toBe(false);
    expect(g.show("perch", 1, true)).toBe(false);
    expect(g.dragon.state()).toBe("alert");
  });

  it(`comes in by the last ${LAND_LEFT} seconds of its way in or less, lands on the perch and lies down at once`, () => {
    const g = lone();
    g.land();
    expect(g.dragon.state()).toBe("arrive");
    let t = 0;
    while (g.dragon.state() === "arrive" && t < 30) {
      t += 0.05;
      g.advance(tick(t));
    }
    expect(g.dragon.state()).toBe("lie");
    // (one frame of 50 ms over, at most: the frames do not fall on the end of the way exactly)
    expect(t).toBeLessThanOrEqual(LAND_LEFT + 0.051);
    run(g, t, () => false, 80);
    expect(g.object.position.x).toBeCloseTo(PERCH.at[0], 2);
    expect(g.object.position.y).toBeCloseTo(PERCH.at[1], 2);
    expect(g.object.position.z).toBeCloseTo(PERCH.at[2], 2);
  });

  it("lies and nothing else for two minutes after the way in: no sleep, no fire, no stand, no flight of its own", () => {
    const g = lone({ seed: 3 });
    g.land();
    const states: string[] = [];
    let t = 0;
    // the way in (at most six seconds), then two minutes, a frame of 50 ms at a time
    for (let n = 0; n < (LAND_LEFT + 120) / 0.05; n++) {
      t += 0.05;
      g.advance(tick(t));
      if (states[states.length - 1] !== g.dragon.state()) states.push(g.dragon.state());
    }
    expect(states).toEqual(["arrive", "lie"]);
    expect(g.dragon.inspect().firing).toBe(false);
  });

  it("with the clock standing in the way in, it lies on the perch at once, and goes on lying when the clock moves again", () => {
    const g = lone();
    g.land();
    g.advance(tick(0.5));
    expect(g.dragon.state()).toBe("arrive");
    g.advance(tick(0.55, 0.05, true));
    expect(g.dragon.state()).toBe("lie");
    expect(g.object.position.x).toBeCloseTo(PERCH.at[0], 2);
    expect(g.object.position.y).toBeCloseTo(PERCH.at[1], 2);
    run(g, 1, () => false, 400);
    expect(g.dragon.state()).toBe("lie");
  });

  it("with less motion from the start, it is lying at once, with no way in", () => {
    const g = lone();
    g.land();
    g.advance(tick(0, 0, true));
    expect(g.dragon.state()).toBe("lie");
    expect(g.dragon.inspect().pose).toBe("lie");
    expect(g.object.position.y).toBeCloseTo(PERCH.at[1], 2);
  });
});
